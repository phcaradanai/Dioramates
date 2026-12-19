/**
 * PocketWorld — the one runtime shared by the Studio viewport and the desktop window.
 * It builds everything from Content and can re-apply changed sections live, so a Studio edit is
 * the runtime asset (no separate export or rebuild step).
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { AO_OUTPUT, PbGTAOPass, aoAudit } from '../render/ao.ts';
import { buildStudioEnvMap } from '../render/studioEnv.ts';
import type { Content, GraphicsBudgetT, GraphicsQualityT, ObjectDefT, QualityTierT, RepresentationT, SectionKey } from '../core/schema.ts';
import { checkConnections, resolveTiles, resolveSlots, type ResolvedSlot, type ResolvedTile } from '../core/tiles.ts';
import { NavGrid, computePois, type NavCell, type Poi } from '../core/nav.ts';
import { buildPhysicalLayout, physicalMotion } from '../core/physical.ts';
import { Rng, clamp, damp } from '../core/rng.ts';
import { WindField, makeWindSample } from '../core/wind.ts';
import { BendField, makePusher, type Pusher } from '../core/bendField.ts';
import { Ledger, newSave, parseSave, type SaveState, type SavedCreature } from '../core/economy.ts';
import { mergeScene } from '../core/sceneOps.ts';
import type { PlayerResult } from '../core/playerApi.ts';
import type { TilePlacementT } from '../core/schema.ts';
import { GamePlayer, type GamePlayerOptions } from './player.ts';
import { CHANNEL, SurfaceState, type SurfaceDebug, type SurfaceSeed } from '../core/surfaces.ts';
import { Weather, applyWeatherStart, type Season, type WeatherMode } from '../core/weather.ts';
import { EnvEvent, EnvEventBus, ENV_EVENT_TYPES, type EnvEventHandler } from '../core/envEvents.ts';
import { MaterialLibrary, createWorldUniforms, setGrade, type WorldUniforms } from '../render/materials.ts';
import { buildSeams, buildTile, disposeTile, waterParams, type TileView } from '../render/terrain.ts';
import { buildFallSheets, type FallSheets } from '../render/waterfall.ts';
import { PropFactory, type PropView } from '../render/props.ts';
import { preloadVisualMeshes, visualAnchors } from '../render/visual.ts';
import { GroundLight } from '../render/groundTex.ts';
import { Scatter } from '../render/scatter.ts';
import { GpuTimer } from '../render/gpuTimer.ts';
import { sceneDiagnostics, type SceneDiagnostics } from '../render/diagnostics.ts';
import { LightRig, applySolarState, sampleTime, studioKeyElevation, type LightState } from '../render/lighting.ts';
import { atmosphereLeaves, atmosphereStartHour, mistAmount } from '../core/atmosphere.ts';
import { Sky, type BackdropMode } from '../render/sky.ts';
import { CelestialState, localHour, paletteHourFor, type SolarLocation } from '../core/solar.ts';
import { SolarDebug, type SolarDebugOptions, type SolarDebugReport } from '../render/solarDebug.ts';
import { SunScattering, type AtmosphereDebug } from '../render/sunScattering.ts';
import { Rainbow } from '../render/rainbow.ts';
import { WindStreaks } from '../render/windStreaks.ts';
import { WeatherMoments } from '../core/weatherMoments.ts';
import { Particles, Emotes, type EmotePalette, type FxEnv } from '../render/fx.ts';
import { VegetationSystem, type VegetationFrame, type VegetationHost } from './vegetationSystem.ts';
import { Precipitation, type PrecipitationHit, type PrecipitationKind } from '../render/precipitation.ts';
import { PrecipitationField } from '../render/precipitationField.ts';
import { ToyStyle } from '../render/toyStyle.ts';
import { SurfaceAudio } from '../render/surfaceAudio.ts';
import { SurfaceView } from '../render/surfaceView.ts';
import { MarineLife } from '../render/marine.ts';
import { Wildlife, type WildlifeEnv } from '../render/wildlife.ts';
import { WILDLIFE_KINDS, type WildlifeKind } from '../core/wildlife.ts';
import { fluidBodies } from '../core/fluidBodies.ts';
import type { PondRect } from '../core/waterLayers.ts';
import { WindSand } from '../render/windSand.ts';
import { Ambient } from '../render/ambient.ts';
import { HearthField, HEARTH_FALLBACK, type HearthPlacement } from '../render/hearth.ts';
import { createCreatureRig } from '../render/creatureFactory.ts';
import { restPose } from '../core/anim.ts';
import { crowdBounce } from '../core/crowd.ts';
import { renderCreaturePortrait, renderCreaturePortraitAsync, type PortraitRequest } from '../render/portrait.ts';
import { preloadFamilyModels } from '../render/familyRig.ts';
import { familyMotion, variantRarity } from '../core/families.ts';
import { creatureDesignScale } from '../core/creatureDesign.ts';
import { CreatureAgent, type AgentWorld, type WorldContact } from './agent.ts';
import { CreatureWeatherSystem } from './creatureWeatherSystem.ts';
import { PHYSICS_DT } from './characterPhysics.ts';
import { PhysicalWorld } from './physicalWorld.ts';
import type { WaterEnv, WaterSurface } from '../render/water.ts';
import { WorldCameraController, cameraConfigFromContent } from './worldCamera.ts';
import { AdaptiveRuntime } from './adaptiveRuntime.ts';
import { buildWorldChunks, type WorldChunkRuntime, type WorldHabitatRuntime } from './worldChunks.ts';
import { HABITAT_SCENES } from '../core/content.ts';
import { individualBias, type PersonalityCandidate, type PersonalityRules } from '../core/personality.ts';
import { estimateGpuMemory } from '../render/gpuBudget.ts';

export type WorldMode = 'studio' | 'desktop';
export type Framing = 'diorama' | 'cozy' | 'creature';

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  content: Content;
  mode: WorldMode;
  transparent?: boolean;
  tier?: string;
  save?: SaveState;
  /** Development-only roster override; never enters or mutates the ledger. */
  devCreatureRoster?: { id: string; species: string; variant: string; name: string; spawnTile: string }[];
  /** Trusted gacha machine configuration (the isolated trial profile today). Absent = no machines in the runtime. */
  gacha?: GamePlayerOptions['gacha'];
  /** Legacy trial journal flavor only. Land, placement and monster capacity come from the authoritative tile-derived rule in GamePlayer. */
  progression?: GamePlayerOptions['progression'];
  /** Bond/biography/milestone rules (the isolated trial profile today). Absent = no journal in the runtime. */
  journal?: GamePlayerOptions['journal'];
  /** Garden visit rules (the isolated trial profile today). Absent = no visits. */
  events?: GamePlayerOptions['events'];
  /** Personality candidates per body form (the isolated trial profile today). Absent = every friend behaves as authored. */
  personalities?: PersonalityRules;
  /** Hostable celebrations (the isolated trial profile today). Absent = none. */
  celebrations?: GamePlayerOptions['celebrations'];
  /** Trial profile only: legacy random eggs, colour rerolls and capsule sales retired (owned value preserved). */
  retireLegacy?: boolean;
}

export type PickResult =
  | { kind: 'creature'; agent: CreatureAgent; point: THREE.Vector3 }
  | { kind: 'prop'; prop: PropView; point: THREE.Vector3 }
  | { kind: 'tile'; tile: TileView; point: THREE.Vector3 }
  | { kind: 'none' };

type Listener = (data: unknown) => void;

/**
 * Boot the save: parse either save version, migrate v1 (seeding the roster from the authored scene
 * creature when the old save has none), and fall back to a fresh save when the file is unreadable.
 */
function bootSave(raw: SaveState | undefined, content: Content): { state: SaveState; corrupt: boolean } {
  if (raw) {
    const seed = content.scene.creatures[0];
    const seedCreature: SavedCreature | undefined =
      seed && {
        id: seed.id,
        species: seed.species,
        variant: seed.variant,
        rarity: variantRarity(content, seed.species, seed.variant),
        name: seed.name,
        spawnTile: seed.spawnTile,
      };
    const state = parseSave(raw, {
      seedCreature,
      sceneTiles: content.scene.tiles,
      tileUnlocks: content.economy.tileUnlocks,
      capacities: content.collection.capacities,
    });
    if (state) return { state, corrupt: false };
  }
  return { state: newSave(Date.now()), corrupt: !!raw };
}

export class WorldClock {
  hour = 9.5;
  speed = 1;
  paused = false;
  mode: 'accelerated' | 'local' | 'fixed' = 'accelerated';
  private defaultMode: WorldClock['mode'] = 'accelerated';
  readonly date = new Date();
  cycleMinutes = 18;
  fixedHour = 13;

  configure(c: Content['environment']['clock']): void {
    if (this.mode === this.defaultMode) this.mode = c.mode;
    this.defaultMode = c.mode;
    this.cycleMinutes = c.cycleMinutes;
    this.fixedHour = c.fixedHour;
  }

  update(dt: number, timestamp = Date.now()): void {
    if (this.paused) return;
    if (this.mode === 'accelerated') this.hour = (this.hour + ((dt / 60) * 24 * this.speed) / this.cycleMinutes) % 24;
    else if (this.mode === 'local') {
      this.date.setTime(timestamp);
      this.hour = localHour(this.date);
    } else this.hour = this.fixedHour;
  }
}

/** Surface kind ids carried by `EnvEvent.rainImpact` (payload `b`). */
// 'sand' is appended so every existing payload id stays stable (older saves/evidence keep their meaning).
const HIT_KINDS: ReadonlyArray<PrecipitationHit['kind']> = ['soil', 'grass', 'stone', 'water', 'foliage', 'roof', 'creature', 'sand'];
const LIFT_LEAF = ['leaf_green_a', 'leaf_green_b'];
const LIFT_PETAL = ['leaf_sakura_a', 'leaf_sakura_b'];
const HIT_ID: Readonly<Record<PrecipitationHit['kind'], number>> = { soil: 0, grass: 1, stone: 2, water: 3, foliage: 4, roof: 5, creature: 6, sand: 7 };

export class PocketWorld implements AgentWorld {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  /** Orthographic fixed-perspective World Camera (Bible 16, ADR 0038). Studio and Desktop share this exact camera. */
  readonly camera: THREE.OrthographicCamera & { fov: number; aspect: number };
  readonly worldCamera: WorldCameraController;
  readonly adaptive: AdaptiveRuntime;
  readonly canvas: HTMLCanvasElement;
  readonly mode: WorldMode;
  content: Content;
  readonly uniforms: WorldUniforms = createWorldUniforms();
  readonly lib: MaterialLibrary;
  readonly lights = new LightRig();
  readonly sky = new Sky();
  private readonly sunlight = new SunScattering();
  private solarDebug: SolarDebug | null = null;
  /** lightning, thunder and the rainbow after a shower (scene.atmosphere.weather; ADR 0064) */
  readonly weatherMoments = new WeatherMoments(29);
  private readonly rainbow = new Rainbow();
  /** air streaks riding each gust (scene.atmosphere.breeze.streaks; ADR 0065) */
  private readonly windStreaks = new WindStreaks();
  private readonly breezeSample = makeWindSample();
  private readonly breezeOut = { x: 0, z: 0, gust: 0 };
  /** How friends feel the wind (AgentWorld); null = they don't */
  get breeze(): { lean: number; roll: number; flutter: number; squint: number } | null {
    return this.content.scene.atmosphere?.breeze?.creatures ?? null;
  }
  windAt(x: number, z: number): { x: number; z: number; gust: number } {
    const s = this.wind.sample(x, z, this.breezeSample);
    this.breezeOut.x = s.x; this.breezeOut.z = s.z; this.breezeOut.gust = s.gust;
    return this.breezeOut;
  }
  readonly scatter = new Scatter();
  readonly ground: GroundLight;
  /** joints that close the see-through slits between neighbouring tile bodies */
  private seams: THREE.Mesh | null = null;
  /** runtime sheets over connected waterfalls (ADR 0078); null when no tile pair falls */
  private falls: FallSheets | null = null;
  /** what the current ground bake was made from (a change re-bakes it) */
  private groundSig = '';
  readonly particles = new Particles();
  readonly weather: Weather;
  surface!: SurfaceState;
  surfaceSpeed = 1;
  private readonly surfaceView = new SurfaceView(this.uniforms);
  /** Optional pooled fish school (scene.atmosphere.marine.fish); empty and mesh-free for every older scene. */
  private readonly marine = new MarineLife();
  /** Optional visiting wildlife (scene.wildlife): dragonflies, frogs, bees. Empty and draw-call-free for every scene that does not ask for it. */
  readonly wildlife = new Wildlife();
  private wildlifeSig = '';
  /** Non-frozen water the wildlife may land on, refreshed at each rebuild. */
  private wildlifeWaters: WaterSurface[] = [];
  private readonly wildlifeSplash = (x: number, z: number, strength: number): void => {
    for (const wa of this.wildlifeWaters) if (wa.contains(x, z, 0.1)) { wa.ripple(x, z, strength, this.time); break; }
  };
  /** Optional pooled wind-driven sand grains (scene.atmosphere.windSand); empty and mesh-free for every older scene. */
  private readonly windSand = new WindSand();
  private readonly surfaceAudio: SurfaceAudio;
  private readonly precipitation = new Precipitation();
  private readonly rainField = new PrecipitationField();
  private readonly rainBounds = new THREE.Box3();
  private readonly weatherRender = { density: 0, rainSpeed: 1, snowSpeed: 1, height: 1, rainColor: new THREE.Color(), snowColor: new THREE.Color() };
  private readonly weatherTint = new THREE.Color();
  private readonly windVector = new THREE.Vector3();
  /** Live terrain height for the wind-driven sand field (grains follow the ground along their run). */
  private readonly sandGroundAt = (x: number, z: number): number | undefined => this.groundHeight(x, z);
  private readonly surfacePoint = new THREE.Vector3();
  private readonly litterVelocity = new THREE.Vector3();
  private readonly contactWater = [new THREE.Color(), new THREE.Color()];
  private readonly contactSnow = [new THREE.Color()];
  private readonly contactSoil = [new THREE.Color()];
  private readonly litterColors = { leaf: new THREE.Color(), petal: new THREE.Color() };
  private readonly carriedWater = new WeakMap<CreatureAgent, { water: number; time: number }>();
  private readonly canopyRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  private readonly mistEmitters: { x: number; y: number; z: number; radius: number; rate: number; acc: number; rippleAcc: number; colors: THREE.Color[] }[] = [];
  private readonly mistVel = new THREE.Vector3();
  private readonly flowerTops: THREE.Vector3[] = [];
  private readonly birdPerches: THREE.Vector3[] = [];
  private readonly contextPoint = new THREE.Vector3();
  private contextTick = 0;
  private readonly component = new Map<NavCell, readonly NavCell[]>();
  private readonly contextFlags = new WeakMap<CreatureAgent, { rain: boolean; puddle: number; leaves: number; snow: number; butterfly: number; friend: number }>();
  /** A friend that was just greeted answers a beat later (action → reaction), on the world clock so a pause holds it. */
  private friendReplies: { agent: CreatureAgent; from: CreatureAgent; at: number }[] = [];
  // A pair lasts only as long as the two specific greetings. No timer survives a roster change.
  private duets: { lead: CreatureAgent; answer: CreatureAgent; a: CreatureAgent['brain']['current']; b: CreatureAgent['brain']['current'] }[] = [];
  /** Living World (ADR 0066): stimuli delivered a beat later — a friend following another's look, a staggered gasp at the rainbow. */
  private moments: { agent: CreatureAgent; kind: string; point: THREE.Vector3; at: number; glance: boolean; until: number }[] = [];
  private rainbowSeen = false;
  private lastLightLabel = '';
  /** the cursor's point on the diorama (null = off it), and when it was last on it */
  private cursor: THREE.Vector3 | null = null;
  private cursorAwaySince = -1e9;
  /** Living World counters for evidence: how often each moment happened */
  readonly living = { shared: 0, sharedGlance: 0, rainbow: 0, sunset: 0, cursorGreets: 0, cursorGazeFrames: 0, cursorReturns: 0, cursorGreetTries: 0, play: 0, settle: 0 };
  readonly surfaceEvents = {
  rainHits: { soil: 0, grass: 0, stone: 0, water: 0, foliage: 0, roof: 0, creature: 0, sand: 0 },
    step: 0, land: 0, rest: 0, splashes: 0, powder: 0, grass: 0, displaced: 0,
  };
  private lastRainSplash = -10;
  /** Environment events of this update (rain impacts today; creature and vegetation producers share it). Drained once per update. */
  readonly envBus = new EnvEventBus();
  private readonly envHandlers: Array<EnvEventHandler | undefined> = (() => {
    const table: Array<EnvEventHandler | undefined> = new Array(ENV_EVENT_TYPES).fill(undefined);
    table[EnvEvent.rainImpact] = (x, y, z, _a, b) => this.onRainImpact(x, y, z, HIT_KINDS[b]);
    table[EnvEvent.snowRelease] = (x, y, z, a, b, source) => {
      this.vegetation.onSnowEvent(x, y, z, a, b, source);
      this.creatureWeather.onSnowRelease(x, y, z);
    };
    table[EnvEvent.shake] = (x, y, z, a, _b, source) => this.onCreatureShake(x, y, z, a, source);
    table[EnvEvent.drip] = (x, y, z, a) => this.onDrip(x, y, z, a);
    table[EnvEvent.powder] = (x, y, z, a, b, source) => this.onCreaturePowder(x, y, z, a, b, source);
    table[EnvEvent.litterLift] = (x, y, z) => this.creatureWeather.onLitterLift(x, y, z);
    return table;
  })();
  /** Plants as sources of leaves, petals and snow (src/world/vegetationSystem.ts); built with the props, driven once per update. */
  readonly vegetation: VegetationSystem;
  /** Weather on the creatures themselves (P03 WP5, src/world/creatureWeatherSystem.ts): coats soak, snow settles, loaded creatures shake off. */
  readonly creatureWeather: CreatureWeatherSystem;
  private readonly vegetationFrame: VegetationFrame;
  private readonly snowColor = new THREE.Color(0xf3f7ff);
  private readonly litterVel = new THREE.Vector3(0, 0.45, 0);
  private readonly dripVel = new THREE.Vector3(0, -0.2, 0);
  private readonly shedVel = new THREE.Vector3();
  /** Its own stream: a coat shedding snow never shifts the world's random sequence. */
  private readonly shedRng = new Rng(11);
  private readonly vegetationHost: VegetationHost = {
    surface: () => this.surface,
    spawn: (prop, kind, x, y, z) => {
      const parts = prop.def.variants[prop.variant]?.particles ?? prop.def.particles;
      if (!parts || (parts.kind !== 'leaf' && parts.kind !== 'petal')) return;
      if (x === undefined) { this.spawnFoliageParticle(prop, kind, parts.colors, parts.emitHeight, parts.emitRadius); return; }
      // an authored attachment: the leaf or petal detaches at the anchor itself (petal anchors use the sakura litter colours)
      const colors = kind === 'petal' ? LIFT_PETAL : parts.colors;
      this.particles.emit(kind, this.surfacePoint.set(x, y! - 0.02, z!), this.lib.color(this.rng.pick(colors)));
    },
    lift: (kind, x, y, z, amount) => {
      const colors = kind === 'petal' ? LIFT_PETAL : LIFT_LEAF;
      // only a launch the particle pool accepted is a real lift — that, and nothing else, is what a creature can notice
      const launched = this.particles.emit(kind, this.surfacePoint.set(x, y + 0.03, z), this.lib.color(colors[(this.rng.next() * colors.length) | 0]), { vel: this.litterVel, spread: 0.01, deposit: amount });
      if (launched) this.envBus.push(EnvEvent.litterLift, x, y + 0.03, z, amount);
      return launched;
    },
    puff: (x, y, z, count, size, spread) => {
      this.particles.burst('flake', this.surfacePoint.set(x, y, z), [this.snowColor], count, { speed: 0.2, up: 0.1, spread, size, life: 1.4 });
    },
  };
  readonly emotes: Emotes;
  readonly ambient = new Ambient();
  /** Visual-only hearth field: pooled flames/embers/smoke + one warm light per placed ObjectDef.hearth prop. */
  readonly hearth = new HearthField();
  readonly clock = new WorldClock();
  readonly solar = new CelestialState();
  private solarLocation: SolarLocation | null = null;
  readonly dioramaGroup = new THREE.Group();
  readonly tileGroup = new THREE.Group();
  readonly propGroup = new THREE.Group();
  readonly agentGroup = new THREE.Group();
  readonly overlayGroup = new THREE.Group();
  props: PropView[] = [];
  private rotatingProps: PropView[] = [];
  tiles: TileView[] = [];
  /** Tile-oriented rendering chunks (stable ids, habitat ownership, bounds, fit points); rebuilt with the diorama. */
  chunks: WorldChunkRuntime[] = [];
  /** Logical habitat instances in this world: one for a solo habitat, up to four in a connected world. */
  habitats: WorldHabitatRuntime[] = [];
  worldFitPoints: THREE.Vector3[] = [];
  resolvedTiles: ResolvedTile[] = [];
  slots: ResolvedSlot[] = [];
  nav!: NavGrid;
  private readonly toyStyle = new ToyStyle();
  private gustActive = false;
  private readonly routes = new Map<string, NavGrid>();

  navFor(species: string): NavGrid {
    let grid = this.routes.get(species);
    if (!grid) {
      const { radius, height } = familyMotion(this.content, species);
      const authoredRadius = this.content.families.families[species]?.travel?.bodyRadius;
      const bodyRadius = authoredRadius === undefined ? undefined : authoredRadius * creatureDesignScale(this.content, species);
      grid = NavGrid.forBody(this.content, this.resolvedTiles, this.slots, this.physical.layout, this.nav, { radius, height, bodyRadius });
      this.routes.set(species, grid);
    }
    return grid;
  }
  physical!: PhysicalWorld;
  lastContact: WorldContact | undefined;
  private physicsCarry = 0;
  pois: Poi[] = [];
  agents: CreatureAgent[] = [];
  waters: WaterSurface[] = [];
  readonly propFactory: PropFactory;
  light!: LightState;
  time = 0;
  night = 0;
  readonly bounds = new THREE.Box3();
  /** Studio tools can switch the creature-focus cutaway off (for example while editing a tree) */
  cutaway = true;
  /** y of the lowest tile top: the ground plane the cutaway tests view rays against (set with the diorama) */
  private cutGroundY = 0;
  /** What the camera must keep in frame: the corners of the tile bounds and of every prop's real extent (metric trees are ~4 m tall) */
  private fitPoints: THREE.Vector3[] = [];
  readonly center = new THREE.Vector3();
  radius = 3;
  readonly cameraPosition = new THREE.Vector3();
  playerTarget: THREE.Vector3 | null = null;
  ledger: Ledger;
  /** Player-facing economy runtime (eggs, shop, tiles, collection, onboarding); the desktop overlay consumes it. */
  readonly player: GamePlayer;
  /** true when a provided save could not be read and a fresh one was started (the page backs the file up) */
  saveCorrupt = false;
  personalities: PersonalityRules | undefined;
  /** The candidate personality for a body form (the Player's friend cards read it). */
  personalityOf(species: string): PersonalityCandidate | undefined {
    return this.personalities && Object.hasOwn(this.personalities, species) ? this.personalities[species] : undefined;
  }
  /** Desktop placements, removed starter tiles and slot variants over the authored scene. */
  playerScene: { tiles: TilePlacementT[]; variants: Record<string, string>; removedStarterIds: string[] } = {
    tiles: [], variants: {}, removedStarterIds: [],
  };
  /** set once the constructor's first rebuild has run: applyPlayerScene may rebuild from then on */
  private built = false;
  private readonly devCreatureRoster?: WorldOptions['devCreatureRoster'];
  private breakdownCache: { at: number; rows: { label: string; triangles: number; shadowTriangles: number; drawCalls: number; meshes: number; instances: number }[]; total: { triangles: number; shadowTriangles: number; drawCalls: number } } | null = null;
  tierId = 'medium';
  tier!: QualityTierT;
  /**
   * Effective user-controlled graphics budget (ADR 0040): the requested Low/Medium/High preset, possibly stepped down
   * by Adaptive Graphics within that ceiling. Legacy tier fields above remain for Studio authoring panels only.
   */
  graphics!: GraphicsBudgetT;
  graphicsQuality: GraphicsQualityT | 'legacy' = 'legacy';
  graphicsSource: 'user' | 'legacy-tier' = 'legacy-tier';
  /** Presentation work counters: proof that hidden windows advance logic without visual animation or particle passes. */
  readonly work = { presentationSteps: 0, logicOnlySteps: 0, particleUpdates: 0, animationUpdates: 0 };
  backdropKey = 'sky';
  transparent: boolean;
  /** 'rig' = world drives the camera (desktop, presets); 'external' = Studio orbit controls own it */
  cameraMode: 'rig' | 'external' = 'rig';
  readonly rig = { yaw: 45, pitch: 33, fov: 24, zoom: 1, target: new THREE.Vector3(), offset: new THREE.Vector3(), framing: 'diorama' as Framing, fitDist: 14 };
  private rigCur = { yaw: 45, pitch: 33, dist: 14, target: new THREE.Vector3(), fov: 24 };
  private composer: EffectComposer | null = null;
  private gtao: PbGTAOPass | null = null;
  private listeners = new Map<string, Set<Listener>>();
  private raycaster = new THREE.Raycaster();
  /** the one wind field: its values feed the shader uniforms and the CPU consumers (leaves, rain slant, surface drying) */
  private readonly wind = new WindField();
  private readonly windSample = makeWindSample();
  /** damped-spring lean of grass and flowers around the creatures; uploaded as a small texture only while it moves */
  private readonly bend: BendField;
  private bendTexture: THREE.DataTexture | null = null;
  private bendKey = '';
  private readonly pushers: Pusher[] = [];
  private rng = new Rng(5);
  private pokes: number[] = [];
  private hoverTime = 0;
  private envMap: THREE.Texture | null = null;
  /** the studio settings the current env map was baked from (a change re-bakes it) */
  private envKey = '';
  private envKeyElevation: number | null = null;
  /** Milliseconds the last key re-bake took (diagnostics). */
  envBakeMs = 0;
  /** Effective falling-leaf field for this world: shared environment values overlaid with the scene atmosphere profile. */
  private leavesCfg: Content['environment']['vfx']['leaves'];
  private resolveLeaves(c: Content): Content['environment']['vfx']['leaves'] {
    return atmosphereLeaves(c.environment.vfx.leaves, c.scene.atmosphere);
  }
  width = 1;
  height = 1;
  private overrideMat: THREE.Material | null = null;
  silhouette = false;
  stats = { fps: 0, frameMs: 0, simMs: 0, renderMs: 0, calls: 0, triangles: 0, gpuMs: Number.NaN };
  /** GPU time per frame (timer query); off until a self-test or the Studio's performance panel enables it */
  readonly gpu: GpuTimer;

  constructor(opts: WorldOptions) {
    this.canvas = opts.canvas;
    this.mode = opts.mode;
    this.content = opts.content;
    this.devCreatureRoster = opts.mode === 'desktop' ? opts.devCreatureRoster : undefined;
    this.bend = new BendField(opts.content.environment.grass.spring);
    const env = opts.content.environment;
    const atmo = opts.content.scene.atmosphere;
    this.leavesCfg = this.resolveLeaves(opts.content);
    this.vegetation = new VegetationSystem(env.foliage, this.leavesCfg, env.creatureWeather.dripPerSecond, this.vegetationHost, this.envBus, visualAnchors);
    this.vegetationFrame = { dt: 0, time: 0, wind: this.wind, spring: 0, summer: 0, autumn: 0, snow: 0, rain: 0, drying: 0, temperature: 0, quality: 1, agents: [], random: () => this.rng.next() };
    this.weather = new Weather(opts.content.environment.weather);
    // A habitat with its own atmosphere opens in its authored season (Studio/Desktop previews can override it).
    if (atmo?.defaultSeason) this.weather.setSeason(atmo.defaultSeason);
    // Optional authored opening preview (for example Frostveil's light snow). Omitted leaves the shared cycle untouched;
    // an explicit Studio/Desktop preview later overwrites the same preview slot through setWeatherPreview().
    applyWeatherStart(this.weather, atmo?.weatherStart);
    this.creatureWeather = new CreatureWeatherSystem(env.creatureWeather, {
      envBus: this.envBus,
      weather: this.weather,
      surface: () => this.surface,
      agents: () => this.agents,
      time: () => this.time,
    });
    this.surfaceAudio = new SurfaceAudio(opts.canvas.ownerDocument);
    this.transparent = !!opts.transparent;
    const wcfg = (this.content.environment.camera as unknown as { world?: Parameters<typeof cameraConfigFromContent>[0] }).world;
    const fallbackCfg = { yaw: 45, pitch: 33, margin: 0.9, panMargin: 0.9, damping: 8.5, panDamping: 13, closeHeightFactor: 0.52, worldHeightFactor: 0.9, closeVisibleMax: 5, worldMinVisible: 22, hysteresisTiles: 2, zoomOutMax: 1.35, minZoomIn: 0.75 };
    this.worldCamera = new WorldCameraController(cameraConfigFromContent(wcfg ?? fallbackCfg));
    // `fov`/`aspect` are read-only compatibility fields for Studio authoring tools and legacy evidence scripts; the
    // orthographic projection itself is driven only by the WorldCameraController frustum (viewHeight × viewport aspect).
    this.camera = Object.assign(this.worldCamera.camera, { fov: 24, aspect: 1 });
    this.adaptive = new AdaptiveRuntime(this, this.content);
    this.renderer = new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: true, alpha: true, powerPreference: opts.mode === 'desktop' ? 'low-power' : 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.info.autoReset = false;
    this.gpu = new GpuTimer(this.renderer.getContext());
    this.envMap = this.makeEnvMap();
    this.scene.environment = this.envMap;
    this.lib = new MaterialLibrary(opts.content, this.uniforms);
    this.propFactory = new PropFactory(opts.content, this.lib);
    this.ground = new GroundLight(this.uniforms);
    this.emotes = new Emotes(this.emotePalette());
    const save = bootSave(opts.save, opts.content);
    this.saveCorrupt = save.corrupt;
    const inc = opts.content.economy.incubator;
    save.state.incubator.slots = Math.min(inc.maxSlots, Math.max(inc.startSlots, save.state.incubator.slots));
    this.ledger = new Ledger(opts.content.economy, save.state);
    this.personalities = opts.personalities;
    this.player = new GamePlayer({ world: this, ...(opts.gacha ? { gacha: opts.gacha } : {}), ...(opts.progression ? { progression: opts.progression } : {}), ...(opts.journal ? { journal: opts.journal } : {}), ...(opts.events ? { events: opts.events } : {}), ...(opts.celebrations ? { celebrations: opts.celebrations } : {}), ...(opts.retireLegacy ? { retireLegacy: true } : {}) });
    this.dioramaGroup.name = 'diorama';
    this.tileGroup.name = 'tiles';
    this.propGroup.name = 'props';
    this.agentGroup.name = 'creatures';
    this.overlayGroup.name = 'overlays';
    this.dioramaGroup.add(this.tileGroup, this.propGroup, this.scatter.group);
    this.scene.add(this.sky.group, this.lights.group, this.dioramaGroup, this.agentGroup, this.particles.group, this.precipitation.group, this.surfaceView.group, this.marine.group, this.wildlife.group, this.windSand.group, this.emotes.group, this.ambient.group, this.hearth.group, this.overlayGroup, this.rainbow.mesh, this.windStreaks.mesh);
    this.clock.configure(opts.content.environment.clock);
    this.clock.hour = atmosphereStartHour(opts.content.environment.clock.startHour, atmo);
    this.clock.update(0);
    this.graphics = { ...opts.content.desktop.graphics.presets[opts.content.desktop.graphics.default ?? 'medium'] };
    this.graphicsQuality = opts.content.desktop.graphics.default ?? 'medium';
    this.setQuality(opts.tier ?? (opts.mode === 'studio' ? 'high' : 'medium'), false);
    this.rebuildAll();
    this.built = true;
    this.worldCamera.setFollowResolver((id) => this.agents.find((a) => a.id === id)?.pos ?? null);
    this.applyCameraPreset(opts.content.environment.camera.default, true);
    this.setBackdrop(this.transparent ? 'transparent' : 'sky');
  }

  // ───────────────────────────────────────────── events

  on(name: string, fn: Listener): () => void {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name)!.add(fn);
    return () => this.listeners.get(name)?.delete(fn);
  }

  emit(name: string, data?: unknown): void {
    this.listeners.get(name)?.forEach((fn) => fn(data));
  }

  // ───────────────────────────────────────────── build

  private emotePalette(): EmotePalette {
    const c = (k: string) => this.lib.color(k);
    return { heart: c('emote_heart'), ink: c('emote_ink'), glow: c('bud_glow'), sky: c('curl_sky'), mint: c('bud_mint'), moon: c('moon'), water: c('water_shallow') };
  }

  rebuildAll(): void {
    this.rebuildDiorama();
    void preloadFamilyModels(this.content);
    this.rebuildCreatures();
  }

  /** Reject edits with invalid seams or no common traversable region before mutating ownership. */
  acceptsPlayerScene(placed: readonly TilePlacementT[], variants: Record<string, string>, removedStarterIds: readonly string[] = []): PlayerResult {
    const content = this.content;
    const scene = mergeScene(content.scene, placed, variants, removedStarterIds, this.ledger.state.collection?.objects, Object.keys(content.standards.tile.slots));
    const { tiles, byCoord, issues } = resolveTiles({ ...content, scene });
    const blocked = { ok: false, reason: 'blocked' } as const;
    if (!tiles.length || issues.length || checkConnections(content, tiles, byCoord).some((edge) => !edge.ok)) return blocked;
    const resolved = resolveSlots(content, tiles);
    if (resolved.issues.length) return blocked;
    const layout = buildPhysicalLayout(content, tiles, resolved.slots);
    const nav = new NavGrid(content, tiles, resolved.slots, layout);
    for (const cells of nav.components()) {
      const covered = new Set<string>();
      for (const cell of cells) {
        covered.add(cell.tileId);
        if (covered.size === tiles.length) return { ok: true };
      }
    }
    return blocked;
  }

  applyPlayerScene(tiles: readonly TilePlacementT[], variants: Record<string, string>, removedStarterIds: readonly string[] = []): void {
    this.playerScene = { tiles: [...tiles], variants: { ...variants }, removedStarterIds: [...removedStarterIds] };
    if (!this.built) return;
    this.rebuildDiorama();
    // Picking up a collected tile should not temporarily strand a creature off the dish.
    for (const a of this.agents) {
      if (this.nav.cellAt(a.pos.x, a.pos.z)) continue;
      const safe = this.nav.nearestWalkable(a.pos.x, a.pos.z, Infinity);
      if (safe) a.teleport(safe);
    }
  }

  rebuildDiorama(): void {
    const c = this.content;
    for (const t of this.tiles) {
      this.tileGroup.remove(t.group);
      disposeTile(t);
    }
    for (const p of this.props) this.propGroup.remove(p.group);
    if (this.seams) {
      this.tileGroup.remove(this.seams);
      this.seams.geometry.dispose();
      this.seams = null;
    }
    if (this.falls) {
      this.tileGroup.remove(this.falls.group);
      this.falls.dispose();
      this.falls = null;
    }
    this.tiles = [];
    this.props = [];
    this.rotatingProps.length = 0;
    this.waters = [];
    this.propFactory.setContent(c);
    // the player overlay (placed tiles, chosen looks) rides on top of the authored scene; content stays pristine
    const scene = mergeScene(c.scene, this.playerScene.tiles, this.playerScene.variants, this.playerScene.removedStarterIds, this.ledger.state.collection?.objects, Object.keys(c.standards.tile.slots));
    const { tiles } = resolveTiles({ standards: c.standards, tiles: c.tiles, scene });
    this.resolvedTiles = tiles;
    const rewards = new Map(this.ledger.state.collection?.tiles.map((tile) => [tile.id, tile.defId]));
    for (const t of tiles) {
      const defId = rewards.get(t.id);
      const materials = defId ? c.collection.tileRewards[defId]?.materials : undefined;
      const view = buildTile(t, c, this.lib, { uniforms: this.uniforms, materials });
      this.tiles.push(view);
      this.tileGroup.add(view.group);
      if (view.water) this.waters.push(view.water);
    }
    this.seams = buildSeams(tiles, c, this.lib);
    if (this.seams) this.tileGroup.add(this.seams);
    this.falls = buildFallSheets(tiles, c, this.lib);
    if (this.falls.count) this.tileGroup.add(this.falls.group);
    else {
      this.falls.dispose();
      this.falls = null;
    }
    const { slots } = resolveSlots(c, tiles);
    this.slots = slots;
    // a habitat's breeze may let its trees swing in the wind (motion only: the owner models and their look are untouched)
    const streaks = c.scene.atmosphere?.breeze?.streaks;
    this.windStreaks.configure(streaks ? { ...streaks, color: this.lib.color(streaks.color).clone(), height: [streaks.height[0], streaks.height[1]] } : null);
    const breezeTrees = c.scene.atmosphere?.breeze?.trees;
    const vo = this.propFactory.visuals.options;
    if (vo.wind !== !!breezeTrees || vo.windGain !== (breezeTrees?.gain ?? 1)) {
      vo.wind = !!breezeTrees;
      vo.windGain = breezeTrees?.gain ?? 1;
      this.propFactory.visuals.invalidate();
    }
    for (const s of slots) {
      if (!c.objects.objects[s.fill.object]) continue;
      const pv = this.propFactory.build(s);
      this.props.push(pv);
      if (pv.rotor) this.rotatingProps.push(pv);
      this.propGroup.add(pv.group);
    }
    this.rebuildHearths();
    this.rebuildPhysicalWorld();
    const trail = c.scene.atmosphere?.trail;
    this.surface = new SurfaceState({ ...c, environment: { ...c.environment, surfaces: this.habitatSurfaces(c) } }, tiles, this.surface?.snapshot() ?? this.ledger.state.surface);
    this.uniforms.uTrail.value.set(trail?.strength ?? 0, 0, 0, 0);
    this.uniforms.uTrailTint.value.copy(trail ? this.lib.color(trail.tint) : new THREE.Color(1, 1, 1));
    this.rainField.build(this.surface, this.props);
    { const ys: number[] = []; const b = this.bounds; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) { const cell = this.surface.at(b.min.x + (b.max.x - b.min.x) * i / 12, b.min.z + (b.max.z - b.min.z) * j / 12); if (cell && cell.code !== 'w') ys.push(cell.y); } ys.sort((x, y) => x - y); this.mistGround = ys.length ? ys[ys.length >> 1] : 0; }
    this.rebuildGround();
    this.rebuildScatter();
    // bounds & framing
    this.bounds.makeEmpty();
    const half = c.standards.tile.size / 2;
    for (const t of tiles) {
      this.bounds.expandByPoint(new THREE.Vector3(t.origin[0] - half, -c.standards.tile.baseDepth, t.origin[2] - half));
      this.bounds.expandByPoint(new THREE.Vector3(t.origin[0] + half, t.origin[1] + 0.5, t.origin[2] + half));
    }
    if (this.bounds.isEmpty()) this.bounds.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1));
    this.rainBounds.copy(this.bounds);
    this.rainBounds.max.y = Math.max(this.rainBounds.max.y, this.rainField.top);
    this.flowerTops.length = 0;
    this.birdPerches.length = 0;
    this.mistEmitters.length = 0;
    for (const p of this.props) {
      const pDef = p.def.variants[p.variant]?.particles ?? p.def.particles;
      if (pDef?.kind === 'mist' && pDef.rate > 0) {
        const sc = p.slot.scale;
        this.mistEmitters.push({
          x: p.slot.pos[0],
          y: p.slot.pos[1] + ((pDef.emitHeight[0] + pDef.emitHeight[1]) * 0.5) * sc,
          z: p.slot.pos[2],
          radius: pDef.emitRadius * sc,
          rate: pDef.rate,
          acc: 0,
          rippleAcc: 0,
          colors: pDef.colors.map((k) => this.lib.color(k)),
        });
      }
      if (p.def.category !== 'flower') continue;
      const [x, y, z] = p.slot.pos;
      const top = this.propSurface(p, x, z, y + p.def.height * p.slot.scale * 1.15);
      if (top !== undefined) this.flowerTops.push(new THREE.Vector3(x, top + 0.017, z));
    }
    for (const poi of this.pois) {
      if (!poi.tags.includes('perch')) continue;
      const prop = this.props.find((p) => p.key === poi.objectKey);
      const top = prop && this.propSurface(prop, poi.x, poi.z, poi.y + 0.2);
      if (top !== undefined) this.birdPerches.push(new THREE.Vector3(poi.x, top, poi.z));
    }
    // where the creature-focus cutaway may open: only onto ground inside the tile footprint (no margin), at the lowest tile top
    if (tiles.length) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, y = Infinity;
      for (const t of tiles) {
        x0 = Math.min(x0, t.origin[0] - half);
        x1 = Math.max(x1, t.origin[0] + half);
        z0 = Math.min(z0, t.origin[2] - half);
        z1 = Math.max(z1, t.origin[2] + half);
        y = Math.min(y, t.origin[1]);
      }
      this.uniforms.uCutBounds.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
      this.cutGroundY = y;
    }
    this.bounds.getCenter(this.center);
    this.center.y = 0;
    const size = this.bounds.getSize(new THREE.Vector3());
    this.radius = Math.hypot(size.x, size.z) / 2;
    this.applyEnvironment(true);
    this.rebuildVegetation();
    this.surfaceView.bind(this.surface);
    this.rebuildMarine();
    this.rebuildWildlife();
    this.rebuildWindSand();
    this.particles.clear();
    this.rebuildChunksAndCamera();
    this.emit('rebuilt');
  }

  /** Joined water rects per connected body (ADR 0078), so fish can swim across the seams of one lake. Frozen lakes are excluded. */
  private fishBodies(): PondRect[][] {
    const byId = new Map<string, PondRect>();
    for (const v of this.tiles) if (v.water && !v.water.frozen) byId.set(v.id, v.water.rect);
    return fluidBodies(this.resolvedTiles)
      .map((b) => b.members.map((id) => byId.get(id)).filter((r): r is PondRect => !!r))
      .filter((g) => g.length > 0);
  }

  /** (Re)build the optional fish school from the current scene atmosphere, palette and water rects; clears it at fish 0. */
  private rebuildMarine(): void {
    // Frozen lakes stay blocked water for physics/navigation; no fish lanes are built under the ice.
    this.marine.configure(this.content, this.lib, this.waters.filter((w) => !w.frozen), this.fishBodies(), this.physical.layout.colliders.filter((c) => c.kind === 'object' || c.surface === 'log'));
  }

  /**
   * (Re)build the optional wind-driven sand grains from scene.atmosphere.windSand, the palette and the world xz
   * bounds; clears everything at density 0 or when windSand is absent. Lanes are restricted to dry land (the shared
   * surface profile) and follow the shared terrain height, so grains never skim water or float over a drop.
   */
  private rebuildWindSand(): void {
    const bounds = { minX: this.bounds.min.x, maxX: this.bounds.max.x, minZ: this.bounds.min.z, maxZ: this.bounds.max.z };
    const landAt = (x: number, z: number): boolean => {
      const cell = this.surface?.at(x, z);
      return !!cell && this.surface.profile(cell).kind !== 'water';
    };
    this.windSand.configure(this.content, this.lib, bounds, this.sandGroundAt, landAt);
  }

  /** Collect visual-only hearth effects from the placed props into the one shared scene group. */
  private rebuildHearths(): void {
    const placements: HearthPlacement[] = [];
    for (const p of this.props) {
      if (p.def.hearth) placements.push({ key: p.key, pos: p.slot.pos, scale: p.slot.scale, yaw: p.slot.yaw, def: p.def.hearth });
    }
    this.hearth.configure(placements, {
      orange: this.lib.color('frost_ember_orange', HEARTH_FALLBACK.orange),
      gold: this.lib.color('frost_ember_gold', HEARTH_FALLBACK.gold),
      red: this.lib.color('frost_ember_red', HEARTH_FALLBACK.red),
      smoke: this.lib.color('frost_smoke', HEARTH_FALLBACK.smoke),
    });
  }

  /** Build tile chunks / habitat ownership from the laid-out views, then hand fits to the World Camera and Adaptive Runtime. */
  private rebuildChunksAndCamera(): void {
    const built = buildWorldChunks(this.content, this.resolvedTiles, this.tiles, this.props, (id) => {
      const s = (HABITAT_SCENES as Record<string, { label: string }>)[id];
      return s?.label ?? id;
    });
    this.chunks = built.chunks;
    this.habitats = built.habitats;
    this.worldFitPoints = built.fitPoints;
    this.worldCamera.setWorld({
      bounds: this.bounds,
      fitPoints: built.fitPoints,
      habitats: built.habitats.map((h) => ({ id: h.id, label: h.label, bounds: { minX: h.bounds.min.x, maxX: h.bounds.max.x, minZ: h.bounds.min.z, maxZ: h.bounds.max.z }, fitPoints: h.fitPoints })),
      chunks: built.chunks.map((c) => ({ id: c.id, bounds: c.bounds })),
      defaultHabitatId: built.defaultHabitatId,
    });
    this.adaptive.attach();
    this.cameraPosition.copy(this.camera.position);
  }

  /** Plants of the current props as leaf, petal and snow sources; the snow grid covers the tile footprint plus a margin for overhanging crowns. */
  private rebuildVegetation(): void {
    if (!this.resolvedTiles.length) return;
    const half = this.content.standards.tile.size / 2 + 1;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const t of this.resolvedTiles) {
      x0 = Math.min(x0, t.origin[0] - half);
      x1 = Math.max(x1, t.origin[0] + half);
      z0 = Math.min(z0, t.origin[2] - half);
      z1 = Math.max(z1, t.origin[2] + half);
    }
    this.vegetation.build(this.props, [x0, z0, x1, z1], this.uniforms);
  }

  /** Wind classes and the bend field's look from content; re-sizes the bend grid (and its texture) when the footprint or window changes. */
  private applyBend(): void {
    const { wind, grass } = this.content.environment;
    const u = this.uniforms;
    this.bend.configure(grass.spring);
    const [grassClass, treeClass] = u.uWindClass.value;
    grassClass.set(wind.classes.grass.gain, wind.classes.grass.flutter, wind.classes.grass.lag, wind.classes.grass.jitter);
    // a habitat's breeze may swing its bushes wider (the slow plant class); omitted = the shared class as authored
    const bushGain = this.content.scene.atmosphere?.breeze?.bushes ?? 1;
    treeClass.set(wind.classes.tree.gain * bushGain, wind.classes.tree.flutter, wind.classes.tree.lag, wind.classes.tree.jitter);
    u.uBendLook.value.set((grass.spring.angleDeg * Math.PI) / 180, 0, 1, 0);
    u.uBendTint.value.set(grass.look.shade, grass.look.crush, grass.look.sheen, 0);
    if (!this.resolvedTiles.length) return;
    const half = this.content.standards.tile.size / 2 + 1;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const t of this.resolvedTiles) {
      x0 = Math.min(x0, t.origin[0] - half);
      x1 = Math.max(x1, t.origin[0] + half);
      z0 = Math.min(z0, t.origin[2] - half);
      z1 = Math.max(z1, t.origin[2] + half);
    }
    const key = `${x0},${z0},${x1},${z1},${grass.spring.window},${grass.spring.cellM}`;
    if (key === this.bendKey) return;
    this.bendKey = key;
    const b = this.bend;
    b.setBounds(x0, z0, x1, z1);
    this.bendTexture?.dispose();
    const tex = new THREE.DataTexture(b.data, b.cols, b.rows, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.bendTexture = tex;
    u.uBend.value = tex;
    u.uBendRect.value.set(b.x0, b.z0, 1 / (b.cols * b.cell), 1 / (b.rows * b.cell));
  }

  private rebuildPhysicalWorld(): void {
    const { content, resolvedTiles, slots } = this;
    const layout = buildPhysicalLayout(content, resolvedTiles, slots);
    const old = this.physical;
    this.physical = new PhysicalWorld(layout, content);
    this.routes.clear();
    this.nav = new NavGrid(content, resolvedTiles, slots, layout);
    this.pois = computePois(content, resolvedTiles, slots, this.nav).pois;
    this.component.clear();
    for (const group of this.nav.components()) for (const cell of group) this.component.set(cell, group);
    this.lastContact = undefined;
    for (const a of this.agents) a.rebindPhysical();
    old?.dispose();
  }

  /**
   * Everything driven by environment.json (+ scene ambient counts) that needs no tile/prop geometry.
   * Called on every environment edit, so Studio sliders (wind, fireflies, birds, clouds, water,
   * shadows) apply live. Ambient creatures are only respawned when their build inputs change.
   */
  applyEnvironment(forceAmbient = false): void {
    const c = this.content;
    if (JSON.stringify(c.environment.studio) !== this.envKey) {
      const old = this.envMap;
      this.envMap = this.makeEnvMap();
      this.scene.environment = this.envMap;
      old?.dispose();
    }
    this.wind.configure(c.environment.wind, c.scene.seed);
    this.leavesCfg = this.resolveLeaves(c);
    this.vegetation.configure(c.environment.foliage, this.leavesCfg, c.environment.creatureWeather.dripPerSecond);
    this.creatureWeather.configure(c.environment.creatureWeather);
    this.applyBend();
    const vfx = c.environment.vfx;
    if (this.resolvedTiles.length && this.groundKey() !== this.groundSig) this.rebuildGround();
    this.clock.configure(c.environment.clock);
    this.lights.configure(c, this.center, this.radius, { enabled: this.graphics.shadows, mapSize: this.graphics.shadowMapSize });
    const weather = c.environment.weather;
    this.weather.configure(weather);
    const draw = this.weatherRender;
    draw.density = weather.density;
    draw.rainSpeed = weather.rainSpeed;
    draw.snowSpeed = weather.snowSpeed;
    draw.height = weather.height;
    draw.rainColor.copy(this.lib.color(weather.rainColor));
    draw.snowColor.copy(this.lib.color(weather.snowColor));
    this.weatherTint.copy(this.lib.color(weather.overcastColor));
    if (this.surface) {
      this.surface.config = this.habitatSurfaces(c);
      this.surface.setShelter((cell) => this.rainField.exposure(cell, this.surface));
    }
    this.worldCamera.dockLift = this.mode === 'desktop' ? c.environment.toy?.dockLift ?? 0 : 0;
    this.toyStyle.configure(this.renderer, c.environment.toy);
    this.surfaceAudio.configure(c.environment.surfaces.contacts.volume, c.environment.surfaces.contacts.mute);
    this.surfaceView.configure(this.lib);
    this.contactWater[0].copy(this.lib.color(vfx.water.shallow));
    this.contactWater[1].copy(this.lib.color(vfx.water.foam));
    this.contactSnow[0].copy(draw.snowColor);
    this.contactSoil[0].copy(this.lib.color('soil_dark'));
    this.litterColors.leaf.copy(this.lib.color('leaf_autumn_a'));
    this.uniforms.uAutumnTint.value.copy(this.litterColors.leaf);
    this.litterColors.petal.copy(this.lib.color('leaf_sakura_b'));
    this.sky.build(c, this.lib, this.center, c.scene.ambient.clouds);
    this.sunlight.build(c, this.habitats, this.uniforms.uClouds);
    this.rebuildSolarDebug();
    this.updateSolarShelters();
    this.sky.setMode(this.sky.mode, c, this.lib, this.backdropKey);
    for (const tile of this.tiles) tile.water?.setParams(waterParams(c, this.lib, tile.id));
    this.ambient.birdVisitEvery = vfx.birds.visitEvery;
    this.ambient.birdStay = vfx.birds.stay;
    this.ambient.butterflySpeed = vfx.butterflies.speed;
    this.ambient.landChance = vfx.butterflies.landChance;
    this.ambient.fireflySpeed = vfx.fireflies.speed;
    this.ambient.budAttraction = vfx.fireflies.budAttraction;
    const fireflies = Math.round(c.scene.ambient.fireflies * this.graphics.effectComplexity);
    const pool = c.scene.atmosphere?.night?.pool;
    const sig = JSON.stringify([c.scene.ambient, fireflies, pool ?? null, vfx.butterflies.colors, vfx.birds.colors, this.bounds.min, this.bounds.max]);
    if (forceAmbient || sig !== this.ambientSig) {
      this.ambientSig = sig;
      this.ambient.build({
        butterflies: c.scene.ambient.butterflies,
        fireflies,
        birds: c.scene.ambient.birds,
        butterflyColors: vfx.butterflies.colors.map((k) => this.lib.color(k)),
        birdColors: vfx.birds.colors.map((k) => this.lib.color(k)),
        fireflyColor: this.lib.color(vfx.fireflies.color),
        fireflySize: vfx.fireflies.size,
        bounds: this.bounds,
        pool: pool ? { radius: pool.radius, strength: pool.strength, color: this.lib.color(pool.color) } : null,
      });
    } else this.ambient.setFireflyLook(this.lib.color(vfx.fireflies.color), vfx.fireflies.size);
    this.rebuildWildlife();
  }

  /** (Re)build the optional wildlife from scene.wildlife counts, environment.vfx.wildlife tuning and the palette. Anchors are read live from the water and flower lists. */
  private rebuildWildlife(): void {
    const c = this.content;
    this.wildlifeWaters = this.waters.filter((w) => !w.frozen);
    const tuning = c.environment.vfx.wildlife;
    const counts = c.scene.wildlife ?? {};
    const sig = JSON.stringify([counts, tuning ?? null, c.scene.seed]);
    if (sig === this.wildlifeSig) return;
    this.wildlifeSig = sig;
    // no tuning (an older snapshot without the block) means no wildlife at all, never a guessed default
    if (!tuning) { this.wildlife.clear(); return; }
    const colors = Object.fromEntries(WILDLIFE_KINDS.map((k) => [k, tuning[k].colors.map((ref) => this.lib.color(ref))])) as Record<WildlifeKind, THREE.Color[]>;
    this.wildlife.configure({ counts, tuning: { dragonfly: tuning.dragonfly, frog: tuning.frog, bee: tuning.bee }, colors, seed: c.scene.seed });
  }

  private ambientSig = '';
  private representationRequest = 0;

  /**
   * Switch how hybrid objects (those with a `visual`) are drawn, for the whole world. Display only: physics,
   * navigation, creatures, anchors and saves are untouched. null = each object's own default.
   */
  async setRepresentation(rep: RepresentationT | null): Promise<void> {
    const request = ++this.representationRequest;
    const content = this.content;
    const defs = new Set<ObjectDefT>();
    for (const prop of this.props) {
      const mode = rep ?? prop.def.visual?.representation;
      if (prop.def.visual && (!prop.def.visual.recipe || mode === 'mesh' || mode === 'auto')) defs.add(prop.def);
    }
    const load = preloadVisualMeshes(defs);
    if (load) await load;
    if (request !== this.representationRequest || content !== this.content) return;
    this.propFactory.setRepresentation(rep, this.props);
    this.updateHybridLod();
  }

  /**
   * Candidate (ADR 0048, reversible, default off): draw very heavy trees through their lighter `shadowMesh` derivative as well.
   * Display only; physics, navigation, creatures and saves are untouched. Pass false to return to the source-faithful mesh.
   */
  async setLighterTreeDisplay(on: boolean): Promise<void> {
    if (this.propFactory.visuals.options.lighterDisplay === on) return;
    this.propFactory.visuals.options.lighterDisplay = on;
    this.propFactory.visuals.invalidate();
    await this.setRepresentation(this.propFactory.representation);
  }

  /** Per frame: hand `auto` objects over between sprite and mesh for the current camera. */
  private updateHybridLod(): void {
    // Hybrid tree auto-LOD uses projected size; with the orthographic World Camera its eye position/direction are
    // still valid for a screen-size estimate, so reuse the existing path until an orthographic-specific projection
    // is evaluated (ADR 0039 backlog).
    this.propFactory.updateLod(this.camera as unknown as THREE.PerspectiveCamera, this.props, this.height * this.renderer.getPixelRatio());
  }

  /** Bake the ground light (contact shadows, shade pools, turf patchwork) for the current tiles and props. */
  rebuildGround(): void {
    this.groundSig = this.groundKey();
    this.ground.build(this.content, this.resolvedTiles, this.props, this.lib);
  }

  private groundKey(): string {
    return JSON.stringify([this.content.tiles.ground, this.content.environment.vfx.contactShadow, this.content.scene.seed]);
  }

  rebuildScatter(): void {
    this.scatter.build(this.content, this.resolvedTiles, this.props, this.lib, this.content.scene.scatterDensity * this.graphics.vegetationDensity);
  }

  rebuildCreatures(): void {
    for (const a of this.agents) {
      a.physical.dispose();
      a.rig.dispose();
    }
    this.lastContact = undefined;
    this.agents = [];
    this.creatureWeather.reset();
    const c = this.content;
    // The Studio previews the authored scene roster; the desktop window plays the saved roster.
    const roster: { id: string; species: string; variant: string; name: string; spawnTile: string }[] =
      this.devCreatureRoster ??
      (this.mode === 'studio' || this.content.scene.meta.id === 'world-lab'
        ? c.scene.creatures
        : this.ledger.state.creatures.filter((entry) => entry.active !== false));
    const occupied: { cell: NavCell; radius: number }[] = [];
    roster.forEach((cr, i) => {
      const spawnTile = this.resolvedTiles.find((t) => t.id === cr.spawnTile) ?? this.resolvedTiles[0];
      if (!spawnTile) return;
      const [x, , z] = spawnTile.origin;
      const species = c.families.families[cr.species] ? cr.species : 'curlet';
      if (species !== cr.species) console.warn(`[PocketWorld] Unknown creature species "${cr.species}" for ${cr.id}; using curlet.`);
      const motion = familyMotion(c, species);
      const spawnGap = c.environment.toy?.spawnGap ?? 0.12;
      const routes = this.navFor(species);
      const clear = (candidate: NavCell) => occupied.every(({ cell: other, radius }) =>
        (candidate.x - other.x) ** 2 + (candidate.z - other.z) ** 2 >= (motion.radius + radius + spawnGap) ** 2);
      let cell = routes.nearestWalkable(x, z, Infinity);
      if (!cell || !clear(cell)) {
        let best = Infinity;
        for (const candidate of routes.cells.values()) {
          if (!candidate.walkable || !clear(candidate)) continue;
          const distance = (candidate.x - x) ** 2 + (candidate.z - z) ** 2;
          if (distance < best) {
            best = distance;
            cell = candidate;
          }
        }
      }
      if (!cell || !clear(cell)) return;
      occupied.push({ cell, radius: motion.radius });
      const skin = this.equippedSkin(cr.id);
      const mats = this.lib.creature(species, skin?.binding?.variant ?? cr.variant);
      const rig = createCreatureRig(species, c, mats, this.propFactory.blobMaterial, skin?.presentation.pattern, skin ? undefined : cr.variant);
      this.toyStyle.attach(rig);
      this.agentGroup.add(rig.root);
      const agent = new CreatureAgent({ id: cr.id, name: cr.name, species, variant: cr.variant, rig, content: c, world: this, spawn: cell, seed: 100 + i * 17 + c.scene.seed });
      agent.brain.bias = individualBias(this.personalityOf(species), cr.id, Object.keys(c.behavior.behaviors));
      agent.brain.onChange = (r) => { this.emit('behavior', agent); if (r) this.behaviorStarted(agent, r.id); };
      this.agents.push(agent);
    });
    // fresh rigs need the coat look constants even when the first `applyEnvironment` has already run
    this.creatureWeather.configure(c.environment.creatureWeather);
    // Companion preset follows the same friend across a roster rebuild (or the next awake friend if they went to rest).
    if (this.presentationPreset === 'companion') {
      const keep = this.companionId && this.agents.some((a) => a.id === this.companionId) ? this.companionId : (this.player?.earningIds?.()[0] ?? this.agents[0]?.id ?? null);
      this.companionId = keep;
      // A roster rebuild must not yank a player who has since panned/zoomed away: only keep following if still following.
      if (keep && this.worldCamera.followId) this.worldCamera.focusCreature(keep, true, false);
    }
  }

  /** The image-based light: the content-driven soft studio, or three's RoomEnvironment when the studio is switched off. */
  private makeEnvMap(keyElevation = this.envKeyElevation): THREE.Texture {
    const authored = this.content.environment.studio;
    this.envKey = JSON.stringify(authored);
    this.envKeyElevation = keyElevation;
    // only the key softbox follows a high sun; fill, rim and dome stay as authored
    const studio = keyElevation === null ? authored
      : { ...authored, lights: authored.lights.map((l, i) => ((l.id === 'key' || (i === 0 && !authored.lights.some((k) => k.id === 'key'))) ? { ...l, elevationDeg: keyElevation } : l)) };
    if (studio.enabled) return buildStudioEnvMap(this.renderer, studio);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const tex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return tex;
  }

  /** Re-apply changed content sections live. */
  setContent(content: Content, changed?: Iterable<SectionKey>): void {
    const ch = new Set(changed ?? (Object.keys(content) as SectionKey[]));
    if (ch.has('families') || ch.has('creature')) this.routes.clear();
    const previous = this.content;
    this.content = content;
    if (ch.has('palette') || ch.has('materials')) {
      this.lib.update(content);
      this.emotes.setPalette(this.emotePalette());
      for (const tile of this.tiles) tile.water?.setParams(waterParams(content, this.lib, tile.id));
    } else this.lib.content = content;
    if (ch.has('economy')) this.ledger.def = content.economy;
    if (ch.has('desktop')) this.setQuality(this.tierId, false);
    const structural = ['standards', 'tiles', 'objects', 'scene'].some((k) => ch.has(k as SectionKey));
    // tiles/objects need geometry; palette/material changes alter baked instance colours
    if (structural || ch.has('palette') || ch.has('materials')) this.rebuildDiorama();
    else if (ch.has('environment')) this.applyEnvironment();
    if (ch.has('families')) void preloadFamilyModels(content);
    if (!structural && !ch.has('palette') && !ch.has('materials') && (ch.has('creature') || ch.has('families'))) {
      const from = physicalMotion(previous), to = physicalMotion(content);
      if (from.height !== to.height || from.radius !== to.radius || from.gravity !== to.gravity || from.water !== to.water) {
        this.rebuildPhysicalWorld();
        this.emit('rebuilt');
      }
    }
    const roster = (c: Content) => c.scene.creatures.map(({ id, species, name, spawnTile }) => [id, species, name, spawnTile]);
    const rosterChanged = this.mode === 'studio' && ch.has('scene') && JSON.stringify(roster(content)) !== JSON.stringify(roster(previous));
    if (rosterChanged || ch.has('families') || (this.mode === 'studio' && this.agents.length === 0)) this.rebuildCreatures();
    else {
      for (const a of this.agents) {
        a.setContent(content);
        const variant = ch.has('scene') ? content.scene.creatures.find((entry) => entry.id === a.id)?.variant ?? a.variant : a.variant;
        if (variant !== a.variant || ch.has('creature') || ch.has('palette') || ch.has('materials') || ch.has('collection')) this.setCreatureVariant(a, variant);
      }
    }
    this.emit('content', [...ch]);
  }

  private equippedSkin(creatureId: string) {
    if (this.mode !== 'desktop') return;
    const creature = this.ledger.state.creatures.find((entry) => entry.id === creatureId);
    if (!creature?.skinId) return;
    const instance = this.ledger.state.collection?.skins.find((entry) => entry.id === creature.skinId);
    const skin = instance && this.content.collection.skins[instance.defId];
    if (skin?.binding?.species === creature.species && skin.bodies.includes(creature.species)) return skin;
  }

  updateCreaturePresentation(creatureId: string): void {
    const agent = this.agents.find((entry) => entry.id === creatureId);
    if (agent) this.setCreatureVariant(agent, agent.variant);
  }

  private readonly portraits = new Map<string, string>();
  /** Portrait cache bound (V02): a full catalog grid is ~60 variants × 2 sizes plus looks; oldest entries leave first. */
  private static readonly PORTRAIT_CAP = 256;
  private rememberPortrait(key: string, url: string): void {
    this.portraits.delete(key);
    this.portraits.set(key, url);
    while (this.portraits.size > PocketWorld.PORTRAIT_CAP) {
      const oldest = this.portraits.keys().next().value;
      if (oldest === undefined) break;
      this.portraits.delete(oldest);
    }
  }
  private readonly gradeTint = new THREE.Color();

  /**
   * A small transparent PNG of one creature (species + variant, optionally in a skin's look), drawn from the REAL rig
   * in its rest pose by the shared renderer: the collection, reveal and companion card show faces, not text. Cached;
   * null when the platform cannot render it (the UI then keeps its colour swatch).
   */
  creaturePortrait(species: string, variant: string, skinId?: string | null, size = 176): string | null {
    const key = `${species}/${variant}/${skinId ?? ''}/${size}`;
    const hit = this.portraits.get(key);
    if (hit) return hit;
    const end = this.beginNeutralLight();
    let url: string | null;
    try { url = renderCreaturePortrait(this.portraitRequest(species, variant, skinId ?? null, size)); } finally { end(); }
    if (url) this.rememberPortrait(key, url);
    return url;
  }

  /** Same portrait without a first-use hitch: shaders compile in parallel, then one short draw. Cached. */
  async creaturePortraitAsync(species: string, variant: string, skinId?: string | null, size = 176): Promise<string | null> {
    const key = `${species}/${variant}/${skinId ?? ''}/${size}`;
    const hit = this.portraits.get(key);
    if (hit) return hit;
    let end: (() => void) | null = null;
    const url = await renderCreaturePortraitAsync(this.portraitRequest(species, variant, skinId ?? null, size), () => { end = this.beginNeutralLight(); }, () => { end?.(); });
    if (url) this.rememberPortrait(key, url);
    return url;
  }

  /** A portrait is the creature in neutral light: the live clock, weather and season must never be cached into it. Returns the restore. */
  private beginNeutralLight(): () => void {
    const u = this.uniforms;
    const saved = { grade: u.uGrade.value.w, hero: u.uGradeHero.value.w, haze: u.uHaze.value.w, season: u.uSeason.value.x, focus: u.uFocus.value.w, clouds: u.uClouds.value.map((c) => c.w), night: this.night };
    u.uGrade.value.w = 0; u.uGradeHero.value.w = 0; u.uHaze.value.w = 0; u.uSeason.value.x = 0; u.uFocus.value.w = 0; const savedMist = u.uMist.value.w; u.uMist.value.w = 0;
    u.uClouds.value.forEach((c) => { c.w = 0; });
    this.lib.setNight(0);
    return () => {
      u.uGrade.value.w = saved.grade; u.uGradeHero.value.w = saved.hero; u.uHaze.value.w = saved.haze; u.uSeason.value.x = saved.season; u.uFocus.value.w = saved.focus; u.uMist.value.w = savedMist;
      u.uClouds.value.forEach((c, k) => { c.w = saved.clouds[k]!; });
      this.lib.setNight(saved.night);
    };
  }

  private portraitRequest(species: string, variant: string, skinId: string | null, size: number): PortraitRequest {
    const skin = skinId ? this.content.collection.skins[skinId] : undefined;
    return {
      renderer: this.renderer, content: this.content, species, variant, skinVariant: skin?.binding?.variant ?? null, // no coat pattern: its program costs ~1 s to compile on first use (measured), and it is subtle at portrait size
     
      materials: (sp, v) => this.lib.creature(sp, v), blobMaterial: this.propFactory.blobMaterial, environment: this.envMap, size,
      rest: restPose(this.content.animation),
    };
  }

  setCreatureVariant(agent: CreatureAgent, variant: string): void {
    agent.variant = variant;
    const skin = this.equippedSkin(agent.id);
    const mats = this.lib.creature(agent.species, skin?.binding?.variant ?? variant);
    const next = createCreatureRig(agent.species, this.content, mats, this.propFactory.blobMaterial, skin?.presentation.pattern, skin ? undefined : variant);
    const previous = agent.rig;
    this.toyStyle.attach(next);
    this.agentGroup.add(next.root);
    agent.rig = next;
    this.agentGroup.remove(previous.root);
    previous.dispose();
  }

  // ───────────────────────────────────────────── quality, backdrop, camera

  setQuality(tierId: string, rebuild = true): void {
    const tiers = this.content.desktop.quality.tiers;
    const id = tiers[tierId] ? tierId : tiers.medium ? 'medium' : Object.keys(tiers)[0];
    this.tierId = id;
    this.tier = tiers[id];
    // Legacy authoring tier name (Studio panels / old selftest flags): map to the nearest inspectable Low/Medium/High budget.
    const q: GraphicsQualityT = id === 'eco' || id === 'low' ? 'low' : id === 'high' ? 'high' : 'medium';
    const preset = this.content.desktop.graphics.presets[q];
    const legacy: GraphicsBudgetT = {
      ...preset,
      label: `${this.tier.label} (legacy ${id})`,
      summary: `Legacy quality tier '${id}' mapped to the ${preset.label} user graphics budget.`,
      // The legacy low tier had soft dynamic shadows; keep that authoring look while using the Low budget's other levers.
      ...(id === 'low' ? { shadows: true, shadowMapSize: 1024, shadowCasterBudget: 160 } : {}),
      ...(id === 'eco' ? { shadows: false, shadowCasterBudget: 0 } : {}),
    };
    this.applyGraphicsBudget(legacy, q, { source: 'legacy-tier', rebuild, emitEvent: true });
    this.emit('quality', id);
  }

  /**
   * Apply an inspectable graphics budget at runtime (ADR 0040). Low/Medium/High change only visual representation:
   * render scale, shadow map + caster budget, scatter density, particle/effect/water quality, LOD thresholds and
   * overview fractions. No authoritative object, collider, nav cell, creature, reward or save field is touched.
   */
  applyGraphicsBudget(budget: GraphicsBudgetT, quality: GraphicsQualityT | 'legacy' = 'legacy', opts: { source?: 'user' | 'legacy-tier'; rebuild?: boolean; emitEvent?: boolean } = {}): void {
    const prev = this.graphics;
    const prevShadows = prev?.shadows;
    const prevEffect = prev?.effectComplexity;
    const next: GraphicsBudgetT = { ...budget };
    this.graphics = next;
    this.graphicsQuality = quality;
    this.graphicsSource = opts.source ?? (quality === 'legacy' ? 'legacy-tier' : 'user');
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    // renderScale multiplies the display DPR; capped at 2 so High never allocates unbounded supersampling buffers.
    this.renderer.setPixelRatio(Math.max(0.5, Math.min(2, dpr * next.renderScale)));
    this.renderer.shadowMap.enabled = next.shadows;
    if (!next.shadows || quality === 'low') this.sunlight.releaseTargets();
    this.particles.scale = next.particleDensity;
    if (prevShadows !== undefined && prevShadows !== next.shadows) {
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m) m.needsUpdate = true;
      });
    }
    this.setupComposer();
    const rebuild = opts.rebuild !== false;
    if (this.nav) {
      this.lights.configure(this.content, this.center, this.radius, { enabled: next.shadows, mapSize: next.shadowMapSize });
      if (prevEffect !== undefined && prevEffect !== next.effectComplexity) this.applyEnvironment(false);
    }
    if (rebuild && this.nav && this.built) {
      this.rebuildScatter();
      this.adaptive.refreshScatter();
    }
    this.resize(this.width, this.height);
    if (opts.emitEvent) this.emit('graphics', { quality: this.graphicsQuality, budget: next });
  }

  private setupComposer(): void {
    this.composer?.dispose();
    this.composer = null;
    this.gtao = null;
    // GTAO's depth reconstruction is perspective-only in the pinned three.js pass; the orthographic World Camera (ADR
    // 0038) renders without it until an orthographic AO path is evaluated (backlog, documented in the report).
    if (!this.tier.ao || this.transparent || this.camera.isOrthographicCamera) return;
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    // PbGTAOPass keeps billboards, glows and overlays out of the AO G-buffer (see src/render/ao.ts)
    const gtao = new PbGTAOPass(this.scene, this.camera, Math.max(1, this.width), Math.max(1, this.height));
    gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12 });
    gtao.blendIntensity = 0.65;
    composer.addPass(gtao);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.gtao = gtao;
  }

  /** Diagnostics: show the AO pass's own buffers instead of the final frame. Returns false when this quality tier / backdrop has no AO pass. */
  setAoDebug(mode: 'off' | 'normal' | 'depth' | 'ao'): boolean {
    if (!this.gtao) return false;
    this.gtao.output = { off: AO_OUTPUT.Default, normal: AO_OUTPUT.Normal, depth: AO_OUTPUT.Depth, ao: AO_OUTPUT.AO }[mode];
    return true;
  }

  /** Diagnostics: the meshes the AO G-buffer draws as solid occluders vs the ones it keeps out (with the reason). */
  aoReport(): ReturnType<typeof aoAudit> & { enabled: boolean } {
    return { enabled: !!this.gtao, ...aoAudit(this.scene) };
  }

  setBackdrop(key: string): void {
    const b = this.content.environment.backdrops[key];
    const mode: BackdropMode = key === 'transparent' || b?.mode === 'transparent' ? 'transparent' : (b?.mode ?? 'sky');
    this.backdropKey = key;
    const wasTransparent = this.transparent;
    this.transparent = mode === 'transparent';
    this.sky.setMode(mode, this.content, this.lib, key);
    if (wasTransparent !== this.transparent) this.setupComposer();
  }

  applyCameraPreset(id: string, instant = false): void {
    const p = this.content.environment.camera.presets[id];
    if (!p) return;
    this.rig.yaw = p.yaw;
    this.rig.pitch = p.pitch;
    this.rig.fov = p.fov;
    this.rig.zoom = p.zoom;
    this.rig.offset.set(...p.target);
    // The default approved composition is the fixed gameplay camera. Other presets are Studio authoring views only;
    // the desktop runtime never calls them (no player rotation/tilt exists).
    if (this.mode === 'studio' && (Math.abs(p.yaw - this.worldCamera.config.yawDeg) > 1e-3 || Math.abs(p.pitch - this.worldCamera.config.pitchDeg) > 1e-3)) {
      this.worldCamera.setAuthoringAngles(p.yaw, p.pitch);
      this.worldCamera.focusWorld(instant);
    } else {
      this.worldCamera.resetAuthoringAngles();
      this.worldCamera.reset(instant);
    }
    this.cameraPosition.copy(this.camera.position);
  }

  snapCamera(): void {
    this.worldCamera.snap();
    this.cameraPosition.copy(this.camera.position);
  }

  // ───────────────────────────────────────────── presentation presets (same PocketWorld, same WorldState, same economy)

  private presentationPreset: 'diorama' | 'companion' = 'diorama';
  private companionId: string | null = null;

  /**
   * Diorama (default) or Companion: the very same living world and save, framed close on one awake friend.
   * Nothing is forked, paused, cloned or boosted — only the camera framing and the overlay chrome change.
   */
  setPresentation(preset: 'diorama' | 'companion', creatureId?: string | null): { ok: boolean; companionId: string | null } {
    if (preset !== 'companion') {
      const wasCompanion = this.presentationPreset === 'companion';
      this.presentationPreset = 'diorama';
      this.companionId = null;
      // Leaving Companion hands the player's own manual view back (never a forced reset); the default view only if none.
      if (wasCompanion && this.worldCamera.canResumeManualView) this.worldCamera.resumeManualView(false);
      else this.worldCamera.reset(false);
      return { ok: true, companionId: null };
    }
    const preferred = creatureId || this.player?.earningIds?.()[0] || this.agents[0]?.id || null;
    const target = (preferred && this.agents.find((a) => a.id === preferred)) || this.agents[0];
    this.presentationPreset = 'companion';
    this.companionId = target?.id ?? null;
    const ok = !!target && this.worldCamera.focusCreature(target.id, true, false);
    return { ok, companionId: this.companionId };
  }

  presentationInfo(): { preset: 'diorama' | 'companion'; companionId: string | null; name: string | null } {
    const a = this.companionId ? this.agents.find((x) => x.id === this.companionId) : undefined;
    return { preset: this.presentationPreset, companionId: this.companionId, name: a ? (this.ledger.state.creatures.find((c) => c.id === a.id)?.name ?? a.id) : null };
  }

  /** The cutaway focus: the creature's centre, or off when the feature is disabled or there is no creature. */
  private updateCutaway(a: CreatureAgent | undefined): void {
    if (this.worldCamera.followId) a = this.agents.find(friend => friend.id === this.worldCamera.followId) ?? a;
    const cut = this.content.environment.camera.cutaway;
    const f = this.uniforms.uFocus.value;
    if (!a || !cut.enabled || !this.cutaway || (this.mode === 'desktop' && this.rig.framing === 'diorama' && !this.worldCamera.followId)) {
      f.w = 0;
      return;
    }
    f.set(a.pos.x, a.pos.y + a.rig.worldHeight * 0.85, a.pos.z, cut.radius);
    this.uniforms.uFocusShape.value.set(cut.softness, cut.fadeDistance, cut.backing, this.cutGroundY);
  }

  /**
   * Friends that walk into each other spring apart, equal and opposite (a resting one barely moves), instead of
   * passing through or dragging along. A velocity impulse proportional to the overlap; the agent fades it out.
   */
  private crowdStep(dt: number): void {
    const cfg = this.content.creature.motion.crowd;
    const n = this.agents.length;
    if (!cfg.enabled || n < 2) return;
    for (let i = 0; i < n; i++) {
      const A = this.agents[i]!;
      for (let j = i + 1; j < n; j++) {
        const B = this.agents[j]!;
        if (Math.abs(A.pos.y - B.pos.y) > 0.6) continue;
        const r = crowdBounce(cfg, { x: A.pos.x, z: A.pos.z, radius: A.bodyRadius, resting: A.restingShare }, { x: B.pos.x, z: B.pos.z, radius: B.bodyRadius, resting: B.restingShare }, dt, i * 7 + j);
        if (!r) continue;
        const glance = this.content.environment.toy?.glanceSeconds;
        if (glance && !A.restingShare && !B.restingShare) {
          A.noticeFriend(B, glance);
          B.noticeFriend(A, glance);
        }
        A.nudge(r.ax, r.az);
        B.nudge(r.bx, r.bz);
      }
    }
  }

  /** The shared surface settings, with this habitat's trodden-path memory (scene.atmosphere.trail) when it has one. */
  private habitatSurfaces(c: Content): Content['environment']['surfaces'] {
    const trail = c.scene.atmosphere?.trail;
    return trail ? { ...c.environment.surfaces, grassRecovery: trail.recovery } : c.environment.surfaces;
  }

  /** Legacy compatibility: return the orthographic World Camera to its default habitat view. */
  fitCamera(): void {
    this.worldCamera.reset(false);
  }

  private updateCamera(dt: number, instant = false): void {
    // Companion preset: keep following a living friend; if they went to rest, follow the next awake one in the same world.
    if (this.presentationPreset === 'companion' && !this.agents.some((a) => a.id === this.companionId)) {
      const next = this.player?.earningIds?.().map((id) => this.agents.find((a) => a.id === id)).find(Boolean) ?? this.agents[0];
      this.companionId = next?.id ?? null;
      if (next && this.worldCamera.followId) this.worldCamera.focusCreature(next.id, true, false);
    }
    if (this.cameraMode === 'rig') {
      if (instant) this.worldCamera.snap();
      else this.worldCamera.step(dt);
    }
    this.cameraPosition.copy(this.camera.position);
  }

  resize(w: number, h: number): void {
    this.width = Math.max(1, Math.floor(w));
    this.height = Math.max(1, Math.floor(h));
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.worldCamera.setSize(this.width, this.height, this.renderer.getPixelRatio());
    this.composer?.setSize(this.width, this.height);
    this.gtao?.setSize(this.width, this.height);
    this.solarDebug?.setAspect(this.width / this.height);
    this.cameraPosition.copy(this.camera.position);
  }

  // ───────────────────────────────────────────── AgentWorld

  isNight(): boolean {
    return this.night > 0.5;
  }

  nearestEntity(x: number, z: number, maxDist: number): THREE.Vector3 | null {
    return this.ambient.nearestButterfly(x, z, maxDist);
  }

  gardenContext(): { hour: number; precipitating: boolean } {
    return { hour: this.clock.hour, precipitating: this.weather.precipType !== 'none' || this.weather.previewMode === 'rain' || this.weather.previewMode === 'snow' };
  }

  /** A garden visit's visible effect: weather through the shared preview slot for a while, and/or sparkling dew over the awake friends. */
  playGardenEffect(effect: { weather?: { mode: 'rain' | 'snow'; intensity: number; seconds: number }; dewBurst?: number }): void {
    if (effect.weather && !this.weather.previewMode) {
      this.weather.setPreview(effect.weather.mode, effect.weather.intensity);
      this.visitWeatherLeft = effect.weather.seconds;
    }
    if (effect.dewBurst) {
      const awake = this.agents.filter((a) => !a.brain.sleeping);
      const list = awake.length ? awake : [...this.agents];
      for (let i = 0; i < effect.dewBurst && list.length; i++) {
        const a = list[i % list.length];
        setTimeout(() => this.emotes.spawn('dew', () => a.rig.headWorld), i * 220);
      }
    }
  }
  private visitWeatherLeft = 0;

  // ───────────────────────────────────────────── player-hosted celebrations: gather the guests, then hearts, notes and petals for a while
  private celebration: { left: number; next: number; emotes: readonly string[]; petals: number; sparkles: number; seconds: number; guests: string[]; cx: number; cz: number; cy: number } | null = null;

  playCelebration(effect: { emotes: readonly string[]; petals: number; sparkles: number; gather: boolean; gatherSpacing?: number }, seconds: number, guestIds: readonly string[]): void {
    const guests = this.agents.filter((a) => guestIds.includes(a.id));
    if (!guests.length) return;
    const cx = guests.reduce((s, a) => s + a.pos.x, 0) / guests.length;
    const cz = guests.reduce((s, a) => s + a.pos.z, 0) / guests.length;
    const cy = guests.reduce((s, a) => s + a.pos.y, 0) / guests.length;
    if (effect.gather) {
      guests.forEach((a, i) => {
        const ang = (i / guests.length) * Math.PI * 2;
        const radius = Math.max(0.55, ((effect.gatherSpacing ?? 0) * guests.length) / (Math.PI * 2));
        a.gatherAt(cx + Math.cos(ang) * radius, cy, cz + Math.sin(ang) * radius, seconds);
      });
    }
    this.celebration = { left: seconds, next: 0, emotes: effect.emotes, petals: effect.petals, sparkles: effect.sparkles, seconds, guests: guests.map((a) => a.id), cx, cz, cy };
  }

  private celebrationTick(dt: number): void {
    const c = this.celebration;
    if (!c) return;
    c.left -= dt;
    c.next -= dt;
    if (c.left <= 0) { this.celebration = null; return; }
    if (c.next > 0) return;
    c.next = 1.1;
    const guests = this.agents.filter((a) => c.guests.includes(a.id));
    if (!guests.length) return;
    const who = guests[Math.floor(this.rng.next() * guests.length)];
    this.emote(c.emotes[Math.floor(this.rng.next() * c.emotes.length)], who);
    const at = new THREE.Vector3(c.cx, c.cy + 0.9, c.cz);
    const per = (n: number) => Math.max(0, Math.round((n / c.seconds) * 1.1));
    if (c.petals) {
      const cols = ['flower_pink', 'flower_white'].map((k) => this.lib.color(k));
      for (let i = 0; i < per(c.petals) + (this.rng.next() < ((c.petals / c.seconds) * 1.1) % 1 ? 1 : 0); i++) this.particles.emit('petal', at.clone().add(new THREE.Vector3(this.rng.range(-1, 1), this.rng.range(0, 0.6), this.rng.range(-1, 1))), cols[i % 2], { vel: new THREE.Vector3(this.rng.range(-0.15, 0.15), -0.1, this.rng.range(-0.15, 0.15)), spread: 0.04, life: 6 });
    }
    if (c.sparkles) {
      for (let i = 0; i < per(c.sparkles) + 1; i++) this.particles.emit('sparkle', at.clone().add(new THREE.Vector3(this.rng.range(-0.9, 0.9), this.rng.range(-0.4, 0.5), this.rng.range(-0.9, 0.9))), this.lib.color('bud_glow'));
    }
  }

  // ───────────────────────────────────────────── friends keeping each other company (only with journal friendship rules)
  private socialClock = 0;
  private socialDwell = new Map<string, number>();
  /** Two awake friends that stay near each other for a while notice each other, and the Journal records it. */
  private socialTick(dt: number, presentation: boolean): void {
    const rule = this.player.friendshipRule();
    if (!rule || this.mode !== 'desktop' || this.agents.length < 2) return;
    this.socialClock += dt;
    if (this.socialClock < 0.5) return;
    const step = this.socialClock;
    this.socialClock = 0;
    const near = new Set<string>();
    for (let i = 0; i < this.agents.length; i++) {
      for (let j = i + 1; j < this.agents.length; j++) {
        const a = this.agents[i], b = this.agents[j];
        if (a.brain.sleeping || b.brain.sleeping) continue;
        if (Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) > rule.rangeMeters) continue;
        // Guests of a hosted celebration share that celebration's memory; they are not also recorded as meeting pair by pair.
        if (this.celebration && this.celebration.guests.includes(a.id) && this.celebration.guests.includes(b.id)) continue;
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
        near.add(key);
        const dwell = (this.socialDwell.get(key) ?? 0) + step;
        if (dwell < rule.dwellSeconds) { this.socialDwell.set(key, dwell); continue; }
        this.socialDwell.set(key, 0);
        if (!this.player.noteFriendMeeting(a.id, b.id) || !presentation) continue;
        a.glanceAt(b.pos.x, b.pos.y + 0.3, b.pos.z, 3);
        b.glanceAt(a.pos.x, a.pos.y + 0.3, a.pos.z, 3);
        this.emote('heart', a);
        setTimeout(() => this.emote('heart', b), 400);
      }
    }
    for (const key of this.socialDwell.keys()) if (!near.has(key)) this.socialDwell.delete(key);
  }

  emote(kind: string, agent: CreatureAgent): void {
    this.emotes.spawn(kind, () => agent.rig.headWorld);
  }

  /** A behaviour or reaction began: the journal's source of real shared moments. */
  private behaviorStarted(agent: CreatureAgent, id: string): void {
    this.player.noteMoment(agent.id, id);
  }

  event(name: string, agent: CreatureAgent): void {
    const head = agent.rig.headWorld;
    if (name === 'sneeze') {
      const fwd = new THREE.Vector3(Math.sin(agent.yaw), 0.3, Math.cos(agent.yaw));
      const cols = ['flower_pink', 'flower_white', 'flower_yellow'].map((k) => this.lib.color(k));
      const at = head.clone().add(new THREE.Vector3(0, -0.35, 0)).addScaledVector(fwd, 0.4);
      for (let i = 0; i < 9; i++) this.particles.emit('petal', at, cols[i % 3], { vel: fwd.clone().multiplyScalar(this.rng.range(0.4, 0.9)).add(new THREE.Vector3(this.rng.range(-0.3, 0.3), this.rng.range(0, 0.5), this.rng.range(-0.3, 0.3))), spread: 0.04, life: 7 });
    } else if (name === 'splash') {
      const f = agent.poi?.focus ?? [agent.pos.x + Math.sin(agent.yaw) * 0.4, agent.pos.y - 0.07, agent.pos.z + Math.cos(agent.yaw) * 0.4];
      const p = new THREE.Vector3(f[0], f[1] + 0.01, f[2]);
      this.particles.burst('splash', p, [this.lib.color('water_foam'), this.lib.color('water_shallow')], 10, { speed: 0.45, up: 1.5, spread: 0.04 });
      for (const w of this.waters) if (w.contains(p.x, p.z, 0.3)) w.ripple(p.x, p.z, 1, this.time);
    } else if (name === 'sip') {
      // a creature drinking at the pond: a few drops fall back and ring the water where its mouth was
      const f = agent.poi?.focus ?? [agent.pos.x + Math.sin(agent.yaw) * 0.4, agent.pos.y - 0.07, agent.pos.z + Math.cos(agent.yaw) * 0.4];
      const p = new THREE.Vector3(f[0], f[1] + 0.01, f[2]);
      this.particles.burst('splash', p, [this.lib.color('water_foam')], 3, { speed: 0.12, up: 0.7, spread: 0.03, size: 0.7 });
      this.causal.sips++;
      for (const w of this.waters) {
        if (!w.contains(p.x, p.z, 0.3)) continue;
        w.ripple(p.x, p.z, 0.5, this.time);
        this.causal.sipRipples++;
        break;
      }
    } else if (name === 'touch') {
      const key = agent.poi?.objectKey;
      const prop = this.props.find((pp) => pp.key === key);
      if (prop) this.touchProp(prop, 1);
    } else if (name === 'sniff') {
      const key = agent.poi?.objectKey;
      const prop = this.props.find((pp) => pp.key === key);
      if (prop?.def.category === 'flower') this.particles.emit('sparkle', new THREE.Vector3(...prop.slot.pos).add(new THREE.Vector3(0, 0.2, 0)), this.lib.color('bud_glow'));
    }
  }

  /** Bump an object: sway impulse, falling leaves/petals, sparkles for glowing things. */
  touchProp(prop: PropView, strength: number): void {
    const s = this.uniforms.uShake.value;
    let slot = 0;
    for (let i = 1; i < s.length; i++) if (s[i].z < s[slot].z) slot = i;
    s[slot].set(prop.slot.pos[0], prop.slot.pos[2], this.time, prop.def.interact?.shake ? 0.6 * strength : 0);
    const plant = this.vegetation.plantOf(prop);
    if (plant >= 0) this.vegetation.shake(plant, strength);
    const v = prop.def.variants[prop.variant];
    const parts = v?.particles ?? prop.def.particles;
    if (prop.def.interact?.shake && parts && (parts.kind === 'leaf' || parts.kind === 'petal')) {
      // a touched plant lets go of a handful: from its authored attachments when the recipe has them
      if (plant >= 0) this.vegetation.release(plant, 7);
      else for (let i = 0; i < 7; i++) this.spawnFoliageParticle(prop, parts.kind, parts.colors, parts.emitHeight, parts.emitRadius);
    }
    if (prop.def.category === 'mushroom' || prop.def.category === 'rock') {
      const at = new THREE.Vector3(...prop.slot.pos).add(new THREE.Vector3(0, prop.def.height * prop.slot.scale * 0.8, 0));
      this.particles.burst('sparkle', at, [this.lib.color('bud_glow')], 4, { speed: 0.25, spread: 0.08 });
    }
    this.emit('touch', prop.key);
  }

  private spawnFoliageParticle(prop: PropView, kind: 'leaf' | 'petal', colors: string[], h: [number, number], r: number): void {
    const sc = prop.slot.scale;
    const a = this.rng.range(0, Math.PI * 2), rr = Math.sqrt(this.rng.next()) * r * sc;
    const x = prop.slot.pos[0] + Math.cos(a) * rr, z = prop.slot.pos[2] + Math.sin(a) * rr;
    const top = this.propSurface(prop, x, z, prop.slot.pos[1] + prop.def.height * sc * 1.1);
    const pos = this.surfacePoint.set(x, (top ?? prop.slot.pos[1] + this.rng.range(h[0], h[1]) * sc) - 0.025, z);
    this.particles.emit(kind, pos, this.lib.color(this.rng.pick(colors)));
  }

  private propSurface(prop: PropView, x: number, z: number, fromY: number): number | undefined {
    this.canopyRay.ray.origin.set(x, fromY, z);
    return this.canopyRay.intersectObjects(prop.pickables, false)[0]?.point.y;
  }

  private senseEnvironment(agent: CreatureAgent): void {
    if (agent.paused || agent.brain.paused || agent.brain.sleeping || agent.brain.current?.kind === 'reaction') return;
    const pos = agent.pos;
    const origin = this.nav.cellAt(pos.x, pos.z);
    if (!origin?.walkable) return;
    let remembered = this.contextFlags.get(agent);
    if (!remembered) {
      remembered = { rain: false, puddle: -1, leaves: -1, snow: -1, butterfly: -10, friend: -60 };
      this.contextFlags.set(agent, remembered);
    }
    if (this.weather.rain < 0.16) remembered.rain = false;
    if (!remembered.rain && this.weather.rain > 0.42 && (this.surface.at(pos.x, pos.z)?.sky ?? 1) > 0.62) {
      let shelterDist = this.content.environment.creatureWeather.shelterSeekRadius ** 2;
      let shelter: typeof origin | undefined;
      for (const cell of this.component.get(origin) ?? []) {
        if ((this.surface.at(cell.x, cell.z)?.sky ?? 1) > 0.48) continue;
        const d = (cell.x - pos.x) ** 2 + (cell.z - pos.z) ** 2;
        if (d < shelterDist) { shelterDist = d; shelter = cell; }
      }
      if (shelter && agent.context('rain', this.contextPoint.set(shelter.x, shelter.y, shelter.z), this.weather.rain)) {
        remembered.rain = true;
        return;
      }
    }

    const data = this.surface.data;
    const pool = this.surface.config.puddleThreshold;
    const c = this.surface.cellSize;
    // Walkable subcells are the activity anchors, including the edge of a deposit partly covered by a prop.
    let puddle: typeof origin | undefined, leaves: typeof origin | undefined, snow: typeof origin | undefined;
    let pd = 1.35 ** 2, ld = 1.55 ** 2, sd = 1.4 ** 2;
    let pi = -1, li = -1, si = -1;
    const r = Math.ceil(Math.max(1.55, c) / this.nav.cs);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const anchor = this.nav.get(origin.gx + dx, origin.gz + dz);
      if (!anchor?.walkable || this.component.get(anchor) !== this.component.get(origin) || Math.abs(anchor.y - pos.y) > c) continue;
      const cell = this.surface.at(anchor.x, anchor.z);
      if (!cell) continue;
      const d = (anchor.x - pos.x) ** 2 + (anchor.z - pos.z) ** 2;
      const i = cell.index, pack = data[i + CHANNEL.snow];
      if (d < pd && pack < 0.2 && data[i + CHANNEL.water] >= pool) { pd = d; puddle = anchor; pi = i; }
      if (d < ld && pack < 0.25 && data[i + CHANNEL.leaf] + data[i + CHANNEL.petal] > 0.33) { ld = d; leaves = anchor; li = i; }
      if (d < sd && pack > 0.24) { sd = d; snow = anchor; si = i; }
    }
    const point = this.contextPoint;
    if (!puddle) remembered.puddle = -1;
    if (!leaves) remembered.leaves = -1;
    if (!snow) remembered.snow = -1;
    if (puddle && pi !== remembered.puddle && agent.context('puddle', point.set(puddle.x, puddle.y, puddle.z), data[pi + CHANNEL.water] * (1 - this.creatureWeather.wetOf(agent) * 0.7))) remembered.puddle = pi;
    else if (leaves && li !== remembered.leaves && agent.context('leaf_pile', point.set(leaves.x, leaves.y, leaves.z), Math.min(1, data[li + CHANNEL.leaf] + data[li + CHANNEL.petal]))) remembered.leaves = li;
    else if (snow && si !== remembered.snow && agent.context('snow', point.set(snow.x, snow.y, snow.z), data[si + CHANNEL.snow])) remembered.snow = si;
    else if (this.time - remembered.butterfly > 12) {
      const fly = this.nearestEntity(pos.x, pos.z, 1.45);
      if (fly && agent.context('butterfly', fly)) remembered.butterfly = this.time;
      else this.senseFriend(agent, remembered);
    } else this.senseFriend(agent, remembered);
  }

  /**
   * Two friends that have not greeted each other for a while come close: one notices and greets (faces the friend, a
   * little note, a greet or a happy bounce), and the friend answers a beat later — a small social exchange instead of
   * two creatures standing side by side. Content-driven: only a reaction listening for the `friend` stimulus does it.
   */
  private senseFriend(agent: CreatureAgent, remembered: { friend: number }): void {
    const gap = this.content.behavior.reactions.greet_friend?.cooldown ?? 40;
    if (this.time - remembered.friend < gap) return;
    let best: CreatureAgent | undefined, bd = 1.5 ** 2;
    for (const other of this.agents) {
      if (other === agent || other.paused || other.brain.sleeping || Math.abs(other.pos.y - agent.pos.y) > 0.5) continue;
      const d = (other.pos.x - agent.pos.x) ** 2 + (other.pos.z - agent.pos.z) ** 2;
      if (d < bd) { bd = d; best = other; }
    }
    if (!best) return;
    const theirs = this.contextFlags.get(best);
    if (theirs && this.time - theirs.friend < gap * 0.5) return; // it was just greeted by someone else
    if (!agent.context('friend', this.contextPoint.set(best.pos.x, best.pos.y + best.rig.worldHeight * 0.6, best.pos.z))) return;
    remembered.friend = this.time;
    if (theirs) theirs.friend = this.time;
    else this.contextFlags.set(best, { rain: false, puddle: -1, leaves: -1, snow: -1, butterfly: -10, friend: this.time });
    const delay = this.content.behavior.living?.company?.reply;
    this.friendReplies.push({ agent: best, from: agent, at: this.time + (delay ? this.rng.range(...delay) : 0.45) });
  }

  /**
   * A friend noticed something (CreatureAgent calls this when a stimulus starts a reaction). With behavior.living.shared,
   * the awake friends close by follow its look a beat later: they turn to it and may come and see (`shared` stimulus);
   * a busy one at least glances over. Distinct timing per friend comes from the delay range and each body form's tempo.
   */
  noticed(agent: CreatureAgent, kind: string, point: THREE.Vector3): void {
    const sh = this.content.behavior.living?.shared;
    if (!sh || !(sh.stimuli as readonly string[]).includes(kind)) return;
    for (const other of this.agents) {
      if (other === agent || other.paused || other.brain.sleeping) continue;
      if (Math.hypot(other.pos.x - agent.pos.x, other.pos.z - agent.pos.z) > sh.radius) continue;
      this.moments.push({ agent: other, kind: 'shared', point: point.clone(), at: this.time + this.rng.range(sh.delay[0], sh.delay[1]), glance: true, until: 0 });
    }
  }

  /** The cursor's point on the diorama (null = off it). Both hosts (desktop window, Studio viewport) call this as it moves. */
  setCursor(point: THREE.Vector3 | null): void {
    const living = this.content.behavior.living?.cursor;
    // back after a while away: for the next few seconds the nearest awake friend may perk up and greet (when it is free)
    if (point && !this.cursor && living && this.time - this.cursorAwaySince >= living.greetAfter) { this.cursorGreetUntil = this.time + 6; this.living.cursorReturns++; }
    if (!point && this.cursor) { this.cursorAwaySince = this.time; this.cursorGreetUntil = 0; }
    if (point) (this.cursor ??= new THREE.Vector3()).copy(point);
    else this.cursor = null;
  }

  private cursorGreetUntil = 0;
  private cursorGreetNext = 0;

  /**
   * Where a friend looks at something far away: toward it, with `share` of the turn kept toward the viewer — a
   * three-quarter stance, so the gasp or the smile still reads instead of a back turned to the player.
   */
  private stagedPoint(a: CreatureAgent, dx: number, dz: number, y: number, share: number): THREE.Vector3 {
    const l = Math.hypot(dx, dz) || 1;
    let vx = dx / l, vz = dz / l;
    if (share > 0) {
      const cx = this.camera.position.x - a.pos.x, cz = this.camera.position.z - a.pos.z, cl = Math.hypot(cx, cz) || 1;
      vx = vx * (1 - share) + (cx / cl) * share;
      vz = vz * (1 - share) + (cz / cl) * share;
      const vl = Math.hypot(vx, vz);
      if (vl < 0.2) { vx = -dz / l; vz = dx / l; } // straight behind the island: turn side-on
      else { vx /= vl; vz /= vl; }
    }
    return new THREE.Vector3(a.pos.x + vx * 2.5, y, a.pos.z + vz * 2.5); // inside the 3 m a trigger may reach
  }

  private livingTick(): void {
    const L = this.content.behavior.living;
    if (this.cursor && L?.cursor && this.time < this.cursorGreetUntil && this.time >= this.cursorGreetNext) {
      this.cursorGreetNext = this.time + 0.4;
      let best: CreatureAgent | undefined, bd = L.cursor.radius * 1.25;
      for (const a of this.agents) {
        if (a.paused || a.brain.sleeping) continue;
        const d = Math.hypot(a.pos.x - this.cursor.x, a.pos.z - this.cursor.z);
        if (d < bd) { bd = d; best = a; }
      }
      if (best) this.living.cursorGreetTries++;
      if (best && best.context('cursor', this.cursor)) { this.living.cursorGreets++; this.cursorGreetUntil = 0; }
      else if (best?.lastMiss === 'ignored') this.cursorGreetUntil = 0; // it chose not to: one roll per return, not one per retry
    }
    // the cursor: idle awake friends near it keep eye contact (the lowest gaze priority; a cursor on the friend itself means you)
    const cr = L?.cursor?.radius ?? 0;
    for (const a of this.agents) {
      let gaze: THREE.Vector3 | null = null;
      if (this.cursor && cr > 0 && !a.brain.sleeping && !a.paused) {
        const d = Math.hypot(a.pos.x - this.cursor.x, a.pos.z - this.cursor.z);
        if (d < cr) gaze = d < a.rig.worldHeight * 0.45 ? this.camera.position : this.cursor;
      }
      if (a.setCursorGaze(gaze)) this.living.cursorGazeFrames++;
    }
    if (!L) return;
    // the rainbow: once per rainbow, every awake friend turns to it, each a moment apart
    if (L.rainbow !== undefined) {
      const rb = this.weatherMoments.rainbow;
      if (!this.rainbowSeen && rb >= L.rainbow && this.rainbow.mesh.visible) {
        this.rainbowSeen = true;
        this.living.rainbow++;
        const rp = this.rainbow.mesh.position, ry = rp.y + this.rainbow.mesh.scale.y * 0.55;
        for (const a of this.agents) { const t = this.time + this.rng.range(0.1, 1.4); this.moments.push({ agent: a, kind: 'rainbow', point: this.stagedPoint(a, rp.x - a.pos.x, rp.z - a.pos.z, ry, L.staging ?? 0), at: t, glance: false, until: t + 10 }); }
      } else if (rb < 0.05) this.rainbowSeen = false;
    }
    // the golden hour: once per evening (not in rain), friends may stop and watch the sun go down
    const label = this.light?.label ?? '';
    if (L.sunsetLabel && label === L.sunsetLabel && this.lastLightLabel !== label && this.weather.rain < 0.05 && this.weather.snow < 0.05) {
      this.living.sunset++;
      const sd = this.light.sunDir;
      const h = Math.hypot(sd.x, sd.z) || 1;
      for (const a of this.agents) { const t = this.time + this.rng.range(0.2, 2.2); this.moments.push({ agent: a, kind: 'sunset', point: this.stagedPoint(a, sd.x / h, sd.z / h, a.pos.y + 1.2, L.staging ?? 0), at: t, glance: false, until: t + 12 }); }
    }
    this.lastLightLabel = label;
    if (!this.moments.length) return;
    this.moments = this.moments.filter((m) => {
      if (this.time < m.at) return true;
      if (!this.agents.includes(m.agent)) return false;
      if (m.agent.context(m.kind, m.point)) { if (m.kind === 'shared') this.living.shared++; return false; }
      if (m.glance && m.agent.glanceIfFree(m.point, 1.6)) this.living.sharedGlance++;
      // a once-only moment (the rainbow, the golden hour) waits for a friend that is busy or mid-reaction to be free
      if (this.time < m.until && !m.agent.brain.sleeping && m.agent.lastMiss === 'busy') { m.at = this.time + 0.5; return true; }
      return false;
    });
  }

  private friendReplyTick(): void {
    const company = this.content.behavior.living?.company;
    if (this.duets.length) this.duets = this.duets.filter(({ lead, answer, a, b }) => {
      if (!company || !this.agents.includes(lead) || !this.agents.includes(answer) ||
          lead.brain.current !== a || answer.brain.current !== b ||
          lead.pos.distanceToSquared(answer.pos) > company.distance ** 2) {
        // A poke, pet or roster change takes priority. Don't send a partner chasing an old position.
        for (const [agent, greeting] of [[lead, a], [answer, b]] as const) {
          const other = agent === lead ? answer : lead;
          if (greeting && agent.brain.current === greeting && this.agents.includes(agent) &&
              (!this.agents.includes(other) || other.brain.current?.kind === 'reaction' ||
                !company || lead.pos.distanceToSquared(answer.pos) > company.distance ** 2)) {
            agent.stop();
            agent.brain.interrupt(0);
          }
        }
        return false;
      }
      // Each face/approach samples the other's latest position. Paths stay on the checked grid.
      lead.stimulus.copy(answer.pos);
      lead.stimulus.y += answer.rig.worldHeight * 0.6;
      answer.stimulus.copy(lead.pos);
      answer.stimulus.y += lead.rig.worldHeight * 0.6;
      return true;
    });
    if (!this.friendReplies.length) return;
    this.friendReplies = this.friendReplies.filter((r) => {
      if (this.time < r.at) return true;
      const { from: lead, agent: answer } = r;
      if (!this.agents.includes(lead) || !this.agents.includes(answer) || lead.brain.current?.id !== 'greet_friend') return false;
      if (!answer.context('friend', this.contextPoint.set(lead.pos.x, lead.pos.y + lead.rig.worldHeight * 0.6, lead.pos.z))) return false;
      if (!company || answer.brain.current?.id !== 'greet_friend' || !this.rng.chance(company.chance)) return false;
      const quiet = lead.brain.prefersRest(company.tired) || answer.brain.prefersRest(company.tired);
      const kind = quiet ? 'settle' : 'play';
      lead.brain.continueWith(company[kind].lead);
      answer.brain.continueWith(company[kind].answer);
      this.duets.push({ lead, answer, a: lead.brain.current, b: answer.brain.current });
      this.living[kind]++;
      return false;
    });
  }

  setWeatherPreview(mode: WeatherMode | null, intensity?: number): void { this.weather.setPreview(mode, intensity); }

  setSeasonPreview(season: Season | null): void { this.weather.setSeason(season); }

  setSurfaceDebug(mode: SurfaceDebug): void { this.surfaceView.setDebug(mode); }

  seedSurface(kind: SurfaceSeed, x: number, z: number, amount: number): boolean {
    return this.surface.seed(kind, x, z, amount);
  }

  private readonly weatherHitAt = (x: number, z: number): PrecipitationHit | undefined => {
    const hit = this.rainField.hit(this.surface, this.waters, x, z);
    if (!hit) return;
    const d = this.content.creature;
    const r = d.body.width * d.scale * 0.56;
    for (const a of this.agents) {
      const radial = ((x - a.pos.x) ** 2 + (z - a.pos.z) ** 2) / (r * r);
      if (radial >= 1) continue;
      const top = a.rig.headWorld.y;
      const y = top - (top - a.pos.y) * (1 - Math.sqrt(1 - radial)) * 0.65;
      if (y > hit.y) { hit.y = y; hit.kind = 'creature'; }
    }
    return hit;
  };

  /** Shared per-frame input of every pond (rain rings, wind waves, floating litter). `shelter` is 1 where a canopy or roof covers the water. */
  private readonly waterEnv: WaterEnv = {
    rain: 0, windX: 0, windZ: 0, gust: 0, litter: 0, quality: 1,
    shelter: (x, z) => (this.weatherHitAt(x, z)?.kind === 'water' ? 0 : 1),
  };

  /** Where a falling leaf or droplet stops: the pond surface over water (so it floats), otherwise the ground. */
  private readonly fallFloor = (x: number, z: number): number | undefined => {
    for (const wa of this.waters) if (wa.contains(x, z)) return wa.rect.y;
    return this.groundHeight(x, z);
  };

  /** What the leaf, petal and snow-puff particles see each frame: the ground or water they land on, the wind where they are, what a landing does. */
  private readonly fxEnv: FxEnv = {
    heightAt: this.fallFloor,
    wind: this.windVector,
    sampleWind: (x, z, out) => { this.wind.sample(x, z, out); },
    onSplashLand: (x, z) => {
      for (const wa of this.waters) if (wa.contains(x, z, 0.1)) wa.ripple(x, z, 0.35, this.time);
    },
    onLand: (kind, x, y, z, deposit) => this.leafLanded(kind, x, y, z, deposit),
  };

  /** Producer side: a rain particle struck something. Throttled by intensity (heavier rain splashes more often), then queued on the bus. */
  private readonly weatherImpact = (kind: PrecipitationKind, x: number, z: number, hit: PrecipitationHit): void => {
    if (kind !== 'rain') return; // Snow builds from the exposure field, not camera/quality-dependent particles.
    this.surfaceEvents.rainHits[hit.kind]++;
    if (hit.kind === 'water') {
      // the pond owns its rain rings: real drop impacts (WaterSurface.rainHit), no statistical spawner
      for (const wa of this.waters) if (wa.contains(x, z, 0.05)) wa.rainHit(x, z, this.time);
      return;
    }
    const [light, heavy] = this.surface.config.splashGap;
    if (this.time - this.lastRainSplash < light + (heavy - light) * clamp(this.weather.rain, 0, 1)) return;
    this.lastRainSplash = this.time;
    this.envBus.push(EnvEvent.rainImpact, x, hit.y, z, this.weather.rain, HIT_ID[hit.kind]);
  };

  /** Consumer side (`EnvEvent.rainImpact`): a ring inside a puddle, a splash on wet ground, a bounce on stone or a roof. */
  private onRainImpact(x: number, y: number, z: number, kind: PrecipitationHit['kind']): void {
    // The hit height picks the level: a drop landing on a raised mound or a roof never touches the cell of the ground below it.
    const cell = this.surface.at(x, z, y);
    const pool = cell && (kind === 'soil' || kind === 'grass' || kind === 'stone' || kind === 'sand') && y <= cell.y + 0.005 &&
      this.surface.data[cell.index + CHANNEL.water] >= this.surface.config.puddleThreshold;
    if (pool) {
      this.surfaceView.ripple(x, y + 0.009, z, this.time, 0.42, 0.095);
    } else if (kind === 'soil' || kind === 'grass' || kind === 'sand') {
      if (!cell || this.surface.data[cell.index + CHANNEL.wet] < 0.32) return;
      this.particles.burst('splash', this.surfacePoint.set(x, y + 0.01, z), kind === 'soil' || kind === 'sand' ? this.contactSoil : this.contactWater,
        1, { up: 0.2, speed: 0.18, size: 0.35, spread: 0.006, life: 0.18 });
    } else {
      const hard = kind === 'stone' || kind === 'roof';
      this.particles.burst('splash', this.surfacePoint.set(x, y + 0.012, z), this.contactWater, hard ? 3 : 1,
        { up: hard ? 0.55 : 0.26, speed: kind === 'roof' ? 0.52 : 0.22, size: hard ? 0.48 : 0.39, spread: 0.008, life: 0.24 });
    }
  }

  /** Consumer side (`EnvEvent.shake`): the creature shook itself off — a puff of snow and a spray of droplets off the coat. */
  private onCreatureShake(x: number, y: number, z: number, strength: number, source: number): void {
    const wx = this.creatureWeather.weatherOf(source);
    if (!wx) return;
    if (wx.snow > 0.05) {
      this.shedSnow(source, x, y, z, 4 + Math.round(12 * wx.snow * strength), 0.5 * strength, 0.45, 0.28, 0.9, 1.2, 0.4);
    }
    if (wx.wet > 0.05) {
      this.particles.burst('splash', this.surfacePoint.set(x, y, z), this.contactWater,
        3 + Math.round(7 * wx.wet * strength), { speed: 0.4 * strength, up: 0.5, spread: 0.22, size: 0.5, life: 0.5 });
    }
  }

  /** Consumer side (`EnvEvent.drip`): one drop falls off a soaked coat or a wet canopy after the rain has moved on. */
  private onDrip(x: number, y: number, z: number, size: number): void {
    this.particles.emit('splash', this.surfacePoint.set(x, y, z), this.contactWater[0],
      { vel: this.dripVel, spread: 0.004, size: 0.3 + 0.4 * size, life: 0.8 });
  }

  /** Consumer side (`EnvEvent.powder`): a trotting snowy creature kicks up a little powder of its own.
   *  `mass` is the true snow that left the coat; `strength` (in b) is the render response, so an honest
   *  small mass still shows a readable puff — no extra emitters, just the shared flake pool. */
  private onCreaturePowder(x: number, y: number, z: number, _mass: number, strength: number, source: number): void {
    this.shedSnow(source, x, y, z, 2 + Math.round(8 * strength), 0.3, 0.12, 0.16, 0.7, 0.9, 0.25);
  }

  /** Snow leaving a coat: each flake starts on the moving mesh (`CreatureRig.snowPoint`: cap, back, ears, tail top) and drifts
   *  away from the body; a share of the count are clumps that fall under gravity. `x,y,z` is the fallback when the rig has no surface. */
  private shedSnow(source: number, x: number, y: number, z: number, count: number, speed: number, up: number, spread: number, size: number, life: number, clumpShare: number): void {
    const rig = this.agents[source]?.rig;
    const at = this.agents[source]?.pos;
    const n = Math.max(1, Math.round(count * this.particles.scale));
    const rng = this.shedRng;
    const origin = this.surfacePoint;
    for (let k = 0; k < n; k++) {
      if (!rig?.snowPoint(rng.next(), rng.next(), origin)) origin.set(x + rng.range(-spread, spread), y, z + rng.range(-spread, spread));
      const away = at ? Math.atan2(origin.x - at.x, origin.z - at.z) : rng.range(0, Math.PI * 2);
      const a = away + rng.range(-0.9, 0.9);
      const sp = speed * rng.range(0.4, 1);
      const clump = rng.next() < clumpShare;
      this.shedVel.set(Math.sin(a) * sp, clump ? 0.05 : up * rng.range(0.7, 1.2), Math.cos(a) * sp * (clump ? 0.6 : 1));
      this.particles.emit(clump ? 'clump' : 'flake', origin, this.snowColor, { vel: this.shedVel, spread: 0.01, size: clump ? 0.6 + 0.5 * size : size, life: clump ? undefined : life });
    }
  }

  surfaceContact(agent: CreatureAgent, contact: WorldContact): void {
    this.lastContact = contact;
    const { kind, position: at, intensity, radius, direction } = contact;
    if (kind === 'bump' || !contact.terrain) return;
    // A bridge deck stands over water cells: footsteps on dry wood should never stamp or splash the water underneath.
    if (contact.surface === 'log' || contact.surface === 'wood') {
      if (kind !== 'rest') this.surfaceAudio.play('soil', intensity * 0.5);
      return;
    }
    // `at.y` is the support height of this grounded contact: a foot on a raised mound or a platform never stamps the level under it.
    const cell = this.surface.at(at.x, at.z, at.y);
    if (!cell) return;
    const now = this.time;
    const previous = this.carriedWater.get(agent);
    const cfg = this.surface.config.contacts;
    const carried = previous ? Math.max(0, previous.water - cfg.dry * (now - previous.time)) : 0;
    const yaw = direction.x || direction.z ? Math.atan2(direction.x, direction.z) : agent.yaw;
    const response = this.surface.contact(cell, at.x, at.z, yaw, intensity, radius, carried, at.y);
    this.surfaceEvents[kind]++;
    if (response.splash > 0) this.surfaceEvents.splashes++;
    if (response.powder > 0) this.surfaceEvents.powder++;
    if (response.kind === 'grass') this.surfaceEvents.grass++;
    if (response.leaves + response.petals > 0.018) this.surfaceEvents.displaced++;
    if (previous) { previous.water = response.carry; previous.time = now; }
    else if (response.carry > 0) this.carriedWater.set(agent, { water: response.carry, time: now });
    const point = this.surfacePoint.set(at.x, at.y + 0.013, at.z);
    for (const water of this.waters) water.contact(at.x, at.z, intensity, now, kind); // a foot or landing on the bank rings the nearest pond
    if (response.splash > 0) {
      let pond = false;
      for (const water of this.waters) {
        if (response.kind !== 'water' || !water.contains(at.x, at.z)) continue;
        point.y = water.rect.y + 0.009;
        water.ripple(at.x, at.z, intensity * 0.8, now);
        pond = true;
      }
      if (!pond) this.surfaceView.ripple(at.x, point.y, at.z, now, intensity, Math.max(radius * 2.8, 0.1));
      if (kind !== 'rest') this.particles.burst('splash', point, this.contactWater, 2 + 8 * intensity * response.splash,
        { speed: 0.42 * intensity, up: 0.70 + 1.15 * intensity, size: 0.85 + 0.50 * intensity, spread: radius * 0.45 });
      this.surfaceAudio.play('water', intensity * response.splash);
    } else if (kind !== 'rest' && (response.powder || response.dust)) {
      const amount = response.powder || response.dust;
      if (response.powder) point.y += this.surface.config.snowDepth * response.powder * 0.45;
      this.particles.burst('dust', point, response.powder ? this.contactSnow : this.contactSoil, 2 + 6 * amount * intensity,
        { speed: 0.33 + 0.42 * intensity, up: 0.16, spread: radius * 0.5, life: 0.56, size: 0.56 + 0.5 * amount });
      this.surfaceAudio.play(response.powder ? 'snow' : 'soil', amount * intensity);
    }
    if (response.leaves > 0.018 || response.petals > 0.018) this.surfaceAudio.play('leaves', intensity);
    this.kickLitter('leaf', response.leaves, point, yaw, intensity);
    this.kickLitter('petal', response.petals, point, yaw, intensity);
  }

  /** Litter a foot displaced: kicked up visibly (1.5× the falling-leaf size), re-deposited where it lands. */
  private kickLitter(kind: 'leaf' | 'petal', amount: number, at: THREE.Vector3, yaw: number, power: number): void {
    if (amount <= 0) return;
    const count = amount < 0.018 ? 0 : 1 + Math.ceil(amount * 8 * this.graphics.particleDensity);
    for (let i = 0; i < count; i++) {
      const a = yaw + this.rng.range(-1.9, 1.9);
      const speed = (0.34 + 0.77 * power) * this.rng.range(0.8, 1.4);
      const vel = this.litterVelocity.set(Math.sin(a) * speed, 0.9 + power * 0.75, Math.cos(a) * speed);
      if (!this.particles.emit(kind, at, this.litterColors[kind], { vel, deposit: amount / count, spread: 0.01, size: 1.5 })) {
        this.surface.deposit(at.x + vel.x * 0.19, at.z + vel.z * 0.19, kind, amount / count);
      }
    }
    if (count === 0) this.surface.deposit(at.x + Math.sin(yaw) * 0.14, at.z + Math.cos(yaw) * 0.14, kind, amount);
  }

  // ───────────────────────────────────────────── input

  pick(ndcX: number, ndcY: number): PickResult {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    let best: PickResult = { kind: 'none' };
    let bestD = Infinity;
    // what a solid surface must be in front of to take the pick away from the creature
    let solidD = Infinity;
    for (const a of this.agents) {
      const hit = this.raycaster.intersectObjects(a.rig.pickables, false)[0];
      // generous hit sphere around the body: tiny creatures should be easy to poke
      const sphere = new THREE.Sphere(a.pos.clone().setY(a.pos.y + a.rig.worldHeight * 0.5), a.rig.worldHeight * 0.62);
      const sp = this.raycaster.ray.intersectSphere(sphere, new THREE.Vector3());
      const d = hit ? hit.distance : sp ? sp.distanceTo(this.raycaster.ray.origin) : Infinity;
      if (d < bestD) {
        bestD = d;
        // a mesh hit loses only to a solid in front of it; a generous sphere pick yields to one in front of the
        // body's middle — no poking the creature through the trunk or the tile edge in front of it
        solidD = hit ? d - 0.05 : d + sphere.radius;
        best = { kind: 'creature', agent: a, point: hit?.point ?? sp! };
      }
    }
    for (const p of this.props) {
      if (!p.group.visible) continue;
      const hit = this.raycaster.intersectObjects(p.pickables, false)[0];
      if (hit && hit.distance < solidD) {
        bestD = solidD = hit.distance;
        best = { kind: 'prop', prop: p, point: hit.point };
      }
    }
    for (const t of this.tiles) {
      if (!t.group.visible) continue;
      const hit = this.raycaster.intersectObjects(t.pickables, false)[0];
      if (hit && hit.distance < bestD - 0.05) {
        bestD = hit.distance;
        best = { kind: 'tile', tile: t, point: hit.point };
      }
    }
    return best;
  }

  /** Player poked a creature (click). Three quick pokes = tickle. An in-flight hop swallows it — no mid-air startle. */
  poke(agent: CreatureAgent): void {
    if (agent.jumpPhase !== 'grounded') {
      this.emit('interaction', { type: 'poke', agent: agent.id });
      return;
    }
    const now = this.time;
    this.pokes = this.pokes.filter((t) => now - t < 2.2);
    this.pokes.push(now);
    const reacted = this.pokes.length >= 3 ? agent.brain.react('tickle', agent) : agent.brain.react('poke', agent);
    if (this.pokes.length >= 3 && reacted) this.pokes = [];
    this.emit('interaction', { type: 'poke', agent: agent.id });
  }

  /** Player clicked the ground: the creature trots over to see. The ripple is world feedback either way; the route
   * itself only retargets when the creature actually takes the call — awake, on its feet, not already mid-hop. */
  call(point: THREE.Vector3): void {
    for (const w of this.waters) if (w.contains(point.x, point.z)) w.ripple(point.x, point.z, 0.8, this.time);
    const a = this.agents[0];
    if (a && a.jumpPhase === 'grounded') {
      const asleep = a.brain.sleeping;
      if (a.brain.react('call', a) && !asleep) this.playerTarget = point.clone();
    }
    this.emit('interaction', { type: 'call' });
  }

  /** Cursor resting on a creature: after a moment it counts as petting. Not mid-hop — it lands first. */
  hover(agent: CreatureAgent | null, dt: number): void {
    if (!agent || agent.jumpPhase !== 'grounded') {
      this.hoverTime = 0;
      return;
    }
    this.hoverTime += dt;
    if (this.hoverTime > 1.4) {
      this.hoverTime = -4;
      agent.brain.react('pet', agent);
    }
  }

  // ───────────────────────────────────────────── simulation

  /** Current camera look-at point (rig mode); the Studio hands it to its orbit controls. */
  get cameraTarget(): THREE.Vector3 {
    return this.worldCamera.target;
  }

  /** Advance only the camera (Studio while the simulation is paused). */
  stepCamera(dt: number): void {
    this.updateCamera(dt);
    this.updateHybridLod();
  }

  /** Studio/QA console controls for the shared runtime. They never write content or settings. */
  setAtmosphereDebug(debug: AtmosphereDebug | null): void {
    this.sunlight.debug = debug;
    this.applyLighting();
  }

  /**
   * Developer-only solar verification: a side camera south of the habitat and/or the trajectory, virtual sun marker,
   * incoming-light arrow and atmosphere volumes. Never enabled by the game; null removes everything.
   */
  setSolarDebug(options: SolarDebugOptions | null): void {
    if (!options || (!options.sideView && !options.marker)) {
      this.solarDebug?.dispose();
      this.solarDebug = null;
      return;
    }
    this.solarDebug ??= new SolarDebug();
    this.solarDebug.options = options;
    this.rebuildSolarDebug();
  }

  private rebuildSolarDebug(): void {
    const debug = this.solarDebug;
    if (!debug) return;
    const orbit = this.content.environment.solar;
    const probe = new CelestialState();
    const sample = (hour: number) => {
      if (!orbit) return this.light.sunDir.clone();
      probe.update(orbit, this.clock.date, hour, this.solarLocation, 1);
      return probe.direction;
    };
    debug.build(this.center, this.radius, sample, this.sunlight.volumeBounds);
    debug.setAspect(this.width / Math.max(1, this.height));
    if (debug.options.marker) this.scene.add(debug.group);
    else debug.group.removeFromParent();
    this.updateSolarDebug();
  }

  private updateSolarDebug(): void {
    const solar = this.solar;
    const active = solar.active === 'none' ? null : solar.active === 'moon' ? solar.moon.direction : this.light.sunDir;
    this.solarDebug?.update(this.light.sunDir, solar.moon.direction, active);
  }

  /** Every solar consumer's direction read back from the live objects (developer verification). */
  solarDebugReport(): SolarDebugReport {
    const debug = this.solarDebug ?? new SolarDebug();
    const matrix = this.sunlight.sampledShadowMatrix;
    return debug.report({
      hour: this.clock.hour, azimuth: this.solar.azimuth, elevation: this.solar.elevation, sunDirection: this.light.sunDir,
      moonDirection: this.solar.moon.direction, moonAzimuth: this.solar.moon.azimuth, moonElevation: this.solar.moon.elevation,
      active: this.solar.active, sunIntensity: this.solar.intensity, moonIntensity: this.solar.moon.intensity,
      scatteringIntensity: this.sunlight.peakStrength, scatteringDrawn: this.sunlight.drew, studioYaw: this.scene.environmentRotation.y,
      // a pass skipped below its visibility floor sampled nothing this frame: report no atmosphere direction
      light: this.lights.sun, atmosphereMatrix: !this.sunlight.drew || matrix.equals(new THREE.Matrix4().identity()) ? null : matrix,
      volumes: this.sunlight.volumeBounds,
    });
  }

  private updateSolarShelters(): void {
    const cfg = this.content.environment.atmosphericSunlight;
    const rects = this.uniforms.uSolarShelters.value;
    const half = this.content.standards.tile.size / 2;
    let count = 0;
    for (const habitat of this.habitats) {
      if (cfg?.profiles[habitat.sceneId]?.directSky !== false || count === rects.length) continue;
      const rect = rects[count++].set(Infinity, Infinity, -Infinity, -Infinity);
      for (const chunk of this.chunks) {
        if (chunk.habitatId !== habitat.id) continue;
        const [x, , z] = chunk.origin;
        rect.set(Math.min(rect.x, x - half), Math.min(rect.y, z - half), Math.max(rect.z, x + half), Math.max(rect.w, z + half));
      }
    }
    this.uniforms.uSolarShelterCount.value = count;
  }

  /** Geographic preview coordinates are opt-in and held only in memory. */
  setSolarLocation(location: SolarLocation | null): void {
    this.solarLocation = location && Number.isFinite(location.latitude) && Number.isFinite(location.longitude)
      ? { latitude: THREE.MathUtils.clamp(location.latitude, -90, 90), longitude: THREE.MathUtils.clamp(location.longitude, -180, 180) }
      : null;
    this.applyLighting();
  }

  /** Re-light for the current clock hour without advancing the simulation (time-of-day scrubbing). */
  applyLighting(): void {
    const c = this.content;
    const look = c.scene.atmosphere?.light; // optional per-habitat light profile; omitted = the shared environment light
    const keys = look?.timeKeys ?? c.environment.timeKeys;
    const precipitation = Math.max(this.weather.rain, this.weather.snow);
    const cloud = precipitation * c.environment.weather.overcast;
    const debugSun = this.sunlight.debug?.sunDirection;
    const override = debugSun && debugSun.every(Number.isFinite) && Math.hypot(...debugSun) > 0 ? debugSun : null;
    let paletteHour = this.clock.hour;
    const orbit = c.environment.solar;
    if (orbit) {
      this.solar.update(orbit, this.clock.date, this.clock.hour, this.solarLocation, 1 - cloud);
      if (override) {
        this.solar.direction.set(...override).normalize();
        this.solar.measure(orbit);
      }
      if (this.solarLocation) {
        if (this.solar.daylight > 0) paletteHour = THREE.MathUtils.clamp(paletteHour, 6.8, 18.4);
      } else if (orbit.artisticArc.palette) {
        // the colour keys' sunrise and sunset land on the arc's real horizon crossings (ADR 0075)
        paletteHour = paletteHourFor(orbit.artisticArc, orbit.artisticArc.palette, this.clock.hour);
      }
    }
    this.light = sampleTime(keys, paletteHour, this.lib);
    if (orbit) applySolarState(this.light, this.solar, orbit, keys[0], this.lib, c.scene.atmosphere?.moon);
    else if (override) this.light.sunDir.set(...override).normalize();
    if (cloud > 0) {
      if (!orbit) this.light.sunIntensity *= 1 - cloud;
      this.light.shadowIntensity *= 1 - cloud * 0.8;
      this.light.hemiIntensity *= 1 + cloud * (orbit?.overcastFill ?? 0);
      this.light.skyTop.lerp(this.weatherTint, cloud * (1 - this.light.night) * 0.65);
      this.light.skyBottom.lerp(this.weatherTint, cloud * (1 - this.light.night) * 0.45);
    }
    this.night = this.light.night;
    this.lights.apply(this.light, c, this.lib, this.scene, this.renderer);
    if (c.environment.studio.enabled && this.envMap) {
      const keyElevation = studioKeyElevation(this.lights.keyDirection, c);
      if (keyElevation !== (this.envKeyElevation ?? c.environment.studio.lights.find((l) => l.id === 'key')?.elevationDeg)) {
        const start = performance.now();
        const old = this.envMap;
        this.envMap = this.makeEnvMap(keyElevation);
        this.scene.environment = this.envMap;
        old.dispose();
        this.envBakeMs = performance.now() - start;
      }
    }
    const atmosphereDebug = this.sunlight.debug;
    if (atmosphereDebug) {
      this.lights.sun.intensity *= Math.max(0, atmosphereDebug.groundIntensity ?? 1)
        * (1 - THREE.MathUtils.clamp(atmosphereDebug.cloudCoverage ?? 0, 0, 1));
    }
    // a lightning flicker brightens everything at once, a little cooler than daylight
    const storm = c.scene.atmosphere?.weather?.storm;
    if (storm && this.weatherMoments.flash > 0) this.renderer.toneMappingExposure *= 1 + this.weatherMoments.flash * storm.flash;
    // One shared grade slot: moonlight by night, the soft warm day grade by day (V01), blended by how dark it is.
    const dayG = look?.dayGrade ?? c.environment.dayGrade;
    const nightG = look?.nightGrade ?? c.environment.nightGrade;
    const nightAmt = this.night * nightG.strength;
    const dayAmt = (1 - this.night) * dayG.strength;
    const gradeAmt = nightAmt + dayAmt;
    this.gradeTint.copy(this.lib.color(dayG.color)).lerp(this.lib.color(nightG.color), gradeAmt > 1e-6 ? nightAmt / gradeAmt : 0);
    setGrade(this.uniforms, this.gradeTint, gradeAmt, { tint: this.lib.color(nightG.color), amount: nightAmt * (look?.heroNight ?? 1) });
    this.uniforms.uGradeChroma.value = look?.gradeChroma ?? (c.environment.nightGrade.chroma ?? 0) * this.night;
    if (look?.cloudShadow) this.uniforms.uCloudCool.value.copy(this.lib.color(look.cloudShadow.cool));
    else this.uniforms.uCloudCool.value.setRGB(1, 1, 1);
    this.sky.update(this.time, this.light, c, this.uniforms, this.height);
    this.sunlight.update(this.light, precipitation, this.time);
    this.uniforms.uHaze.value.set(this.light.skyBottom.r, this.light.skyBottom.g, this.light.skyBottom.b, c.environment.haze.density);
    this.applyMist();
  }

  /**
   * Lightning, thunder and the rainbow after a shower (ADR 0064). The flash is read by applyLighting; a thunder clap
   * rumbles (when sound is on) and every awake friend may startle at it; the rainbow stands behind the island.
   */
  private stepWeatherMoments(dt: number, rain: number): void {
    const w = this.content.scene.atmosphere?.weather;
    const sunUp = (this.light?.night ?? 1) < 0.35;
    const claps = this.weatherMoments.step(dt, rain, sunUp, w?.storm, w?.rainbow);
    for (let i = 0; i < claps; i++) {
      this.surfaceAudio.thunder(Math.min(1, 0.4 + rain * 0.6));
      for (const a of this.agents) this.thunderPos.set(a.pos.x, a.pos.y + 2, a.pos.z), a.context('thunder', this.thunderPos, 1);
      this.emit('thunder', null);
    }
    this.rainbow.update(this.weatherMoments.rainbow * (w?.rainbow?.opacity ?? 0), this.bounds, this.camera, w?.rainbow?.radius ?? 4);
  }
  private readonly thunderPos = new THREE.Vector3();

  private readonly mistLit = new THREE.Color();
  private readonly mistSun = new THREE.Color();
  /** Dawn ground mist (ADR 0063): its amount follows the clock; it is lit by the same sky and sun as the ground under it. */
  private applyMist(): void {
    const mist = this.content.scene.atmosphere?.mist;
    const wet = Math.max(this.weather.rain, this.weather.snow);
    const amount = mist ? Math.max(mistAmount(this.clock.hour, mist.hours) * mist.density * (1 - 0.6 * wet), this.weather.rain * (mist.rain ?? 0)) : 0;
    if (!mist || amount <= 0) { this.uniforms.uMist.value.w = 0; return; }
    const L = this.light;
    // scattered sky light plus a little of the low sun, so the mist is blue-grey before sunrise and golden after it
    this.mistLit.copy(L.hemiSky).multiplyScalar(L.hemiIntensity * 0.55);
    this.mistSun.copy(L.sunColor).multiplyScalar(L.sunIntensity * 0.08);
    this.mistLit.add(this.mistSun).multiply(this.lib.color(mist.color));
    this.uniforms.uMist.value.set(this.mistLit.r, this.mistLit.g, this.mistLit.b, amount);
    this.uniforms.uMistShape.value.set(mist.height, this.mistGround, mist.scale, mist.drift);
  }
  /** Typical ground level of the land (m), measured when the island is rebuilt: the mist sits on it. */
  private mistGround = 0;

  /**
   * Advance the world. `presentation: false` is the hidden/minimized logical-only path: authoritative time, weather,
   * surface accumulation, physics, AI, rewards and player progression still advance, while camera presentation,
   * visual animation evaluation, particles, weather visuals, water/mist visuals, ambience and emotes are skipped.
   */
  update(dt: number, opts: { presentation?: boolean } = {}): void {
    const presentation = opts.presentation !== false;
    if (presentation) this.work.presentationSteps++;
    else this.work.logicOnlySteps++;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    // Camera first: the adaptive runtime classifies chunks/agents from the view this frame renders.
    if (presentation && this.cameraMode === 'rig') this.updateCamera(dt);
    this.adaptive.beforeUpdate(dt);
    const c = this.content;
    this.clock.update(dt);
    if (this.visitWeatherLeft > 0) {
      this.visitWeatherLeft -= dt;
      if (this.visitWeatherLeft <= 0) { this.visitWeatherLeft = 0; this.weather.setPreview(null); } // the visit ends; the normal cycle resumes
    }
    const surfaceDt = dt * this.surfaceSpeed;
    this.weather.step(surfaceDt, this.clock.hour);
    const { rain, snow, seasons } = this.weather;
    this.stepWeatherMoments(dt, rain);
    this.uniforms.uSeason.value.set(seasons.spring, seasons.summer, seasons.autumn, seasons.winter);
    this.applyLighting();
    this.uniforms.uTime.value = this.time;
    const windVec = this.windVector;

    // one travelling gust field: the same numbers drive the shaders and the CPU consumers
    this.wind.step(dt);
    const wv = this.wind.values;
    this.uniforms.uWind.value.set(wv.dirX, wv.dirZ, wv.base, wv.gustAmp);
    this.uniforms.uWindField.value.set(wv.invLambda, wv.frontPhase, wv.turbAmp, wv.turbFreq);
    this.uniforms.uWindTurb.value.set(wv.turbPhase1, wv.turbPhase2, wv.envelope, wv.edge);
    for (const prop of this.rotatingProps) {
      const rotation = prop.rotor!, drive = prop.def.rotor!;
      const { x, z } = prop.group.position;
      const air = this.windAt(x, z);
      const rate = drive.rate + drive.wind * Math.hypot(air.x, air.z) * (1 + air.gust * c.environment.wind.gustStrength);
      rotation.speed += (rate - rotation.speed) * -Math.expm1(-dt / drive.response);
      rotation.group.rotation[drive.axis] += dt * rotation.speed;
    }
    const ws = this.wind.sampleAverage(this.windSample);
    // One canopy rustle per passing front, on the existing opt-in, voice-limited contact bus.
    const breeze = c.scene.atmosphere?.breeze;
    if (!this.gustActive && wv.envelope >= c.environment.wind.front.edge) {
      this.gustActive = true;
      // friends feel the gust arrive: it comes from upwind of each of them
      if (breeze?.creatures) for (const a of this.agents) a.context('gust', this.thunderPos.set(a.pos.x - wv.dirX * 2, a.pos.y, a.pos.z - wv.dirZ * 2), 1);
      if (presentation && this.slots.some(s => c.objects.objects[s.fill.object]?.category === 'tree'))
        this.surfaceAudio.play('leaves', (c.environment.toy?.rustle ?? 0) * c.environment.wind.gustStrength);
    } else if (wv.envelope === 0) this.gustActive = false;
    windVec.set(ws.x, ws.gust * c.environment.wind.gustStrength, ws.z);
    if (presentation) {
      this.windStreaks.update(this.time, wv.envelope, wv.dirX, wv.dirZ, this.bounds, this.camera, (x, z) => this.groundHeight(x, z));
      if (breeze?.sound) this.surfaceAudio.breeze(wv.envelope * breeze.sound);
    }
    this.surface.advance(surfaceDt, rain, snow, windVec.x, windVec.z, this.weather.temperature);
    if (this.time >= this.contextTick) {
      this.contextTick = this.time + 0.75;
      for (const a of this.agents) this.senseEnvironment(a);
    }
    this.friendReplyTick();
    this.livingTick();

    this.physicsCarry += dt;
    while (this.physicsCarry + 1e-9 >= PHYSICS_DT) {
      this.physicsCarry -= PHYSICS_DT;
      // Animation evaluation follows rendered frames: only the last physics substep of a presented update poses the
      // rig; hidden/logical-only updates evaluate no visual animation at all (physics/AI still run every substep).
      const lastSubstep = this.physicsCarry + 1e-9 < PHYSICS_DT;
      this.crowdStep(PHYSICS_DT);
      for (const a of this.agents) a.update(PHYSICS_DT, presentation && lastSubstep);
      this.physical.step();
    }
    for (const a of this.agents) a.interpolate(Math.max(0, this.physicsCarry / PHYSICS_DT), presentation);
    this.socialTick(dt, presentation);
    if (presentation) this.celebrationTick(dt);
    // coats: exposure in, uniforms out; the shake, drips and powder it produces drain on this frame's bus
    if (presentation) this.creatureWeather.update(dt);
    const a0 = this.agents[0];
    if (presentation) {
    this.updateCutaway(a0);
    const grass = c.environment.grass;
    const pushing = Math.min(this.agents.length, grass.spring.maxPushers);
    while (this.pushers.length < pushing) this.pushers.push(makePusher());
    for (let i = 0; i < pushing; i++) {
      const p = this.pushers[i], pos = this.agents[i].pos;
      // frame-to-frame velocity: walking drags the lean along the path, standing still only parts the grass
      const vdt = Math.max(dt, 1e-3);
      const placed = p.strength > 0;
      p.vx = placed ? (pos.x - p.x) / vdt : 0;
      p.vz = placed ? (pos.z - p.z) / vdt : 0;
      p.move = Math.min(1, Math.hypot(p.vx, p.vz) / grass.pushWalkSpeed);
      p.x = pos.x;
      p.z = pos.z;
      p.radius = grass.pushRadius;
      p.strength = grass.pushStrength * grass.sway * (grass.pushIdle + (1 - grass.pushIdle) * p.move);
    }
    if (this.bend.step(dt, this.pushers, pushing) && this.bendTexture) this.bendTexture.needsUpdate = true;

    // plants: falling leaves and petals (more in a gust, a burst when the front passes), snow load and release,
    // litter lifted by gusts, canopy drips after rain
    const leaves = this.leavesCfg, petals = c.environment.vfx.petals;
    const veg = this.vegetationFrame;
    veg.dt = dt;
    veg.time = this.time;
    veg.spring = seasons.spring;
    veg.summer = seasons.summer;
    veg.autumn = seasons.autumn;
    veg.snow = snow;
    veg.rain = rain;
    veg.drying = this.weather.drying;
    veg.temperature = this.weather.temperature;
    veg.quality = this.adaptive.effectScale;
    veg.agents = this.agents;
    this.vegetation.update(veg);
    const fx = this.particles;
    fx.setCaps(leaves.cap, petals.cap);
    fx.setLitterScales(leaves.size, petals.size);
    fx.fallSpeed = leaves.fallSpeed;
    fx.flutter = leaves.flutter;
    fx.leafLife = leaves.life;
    fx.groundLife = leaves.groundLife;
    fx.drag = leaves.drag;
    fx.tumble = leaves.tumble;
    fx.updraft = leaves.updraft;
    fx.gustCarry = leaves.gustCarry;
    fx.petalFall = petals.fallSpeed;
    fx.petalFlutter = petals.flutter;
    fx.petalLife = petals.life;
    fx.update(dt, this.time, this.fxEnv);
    this.work.particleUpdates++;
    this.precipitation.update(dt, rain, snow, windVec, this.rainBounds, this.adaptive.particleScale, this.weatherRender, this.weatherHitAt, this.weatherImpact);
    this.envBus.drain(this.envHandlers);
    const waterEnv = this.waterEnv;
    waterEnv.rain = rain;
    waterEnv.windX = windVec.x;
    waterEnv.windZ = windVec.z;
    waterEnv.gust = ws.gust;
    waterEnv.litter = Math.min(1, 0.15 + seasons.autumn + 0.8 * seasons.spring);
    waterEnv.quality = this.adaptive.waterScale;
    for (const wa of this.waters) wa.update(dt, this.time, waterEnv);
    for (const tile of this.tiles) tile.lava?.update(this.time);
    // Fish are presentation-only: they follow the adaptive effect budget, hide in the effective world overview and
    // never run on hidden/logical-only frames (this block already sits inside the presentation guard).
    this.marine.update(dt, this.time, { quality: this.adaptive.effectScale, overview: this.adaptive.report.overviewActive, windX: windVec.x, windZ: windVec.z });
    // Wind-driven sand grains: same presentation-only guard as the fish, additively thinned by the particle budget,
    // driven by the shared wind vector direction/liveliness and the shared gust envelope (lift + pace).
    this.windSand.update(dt, this.time, {
      quality: this.adaptive.effectScale,
      particleScale: this.adaptive.particleScale,
      overview: this.adaptive.report.overviewActive,
      windX: windVec.x,
      windZ: windVec.z,
      gust: ws.gust,
      groundAt: this.sandGroundAt,
    });
    // Waterfall / spring mist emitters: pooled gentle spray droplets + splash-pool ripples.
    for (const me of this.mistEmitters) {
      me.acc += (me.rate / 60) * dt * this.adaptive.particleScale;
      while (me.acc >= 1) {
        me.acc -= 1;
        const a = this.rng.range(0, Math.PI * 2);
        const rr = this.rng.range(0, me.radius);
        this.surfacePoint.set(me.x + Math.cos(a) * rr, me.y, me.z + Math.sin(a) * rr);
        this.mistVel.set(Math.cos(a) * 0.16, this.rng.range(0.28, 0.55), Math.sin(a) * 0.16 + 0.12);
        const col = me.colors[Math.floor(this.rng.next() * me.colors.length)] ?? this.contactWater[1];
        this.particles.emit('splash', this.surfacePoint, col, { vel: this.mistVel, spread: 0.03, size: this.rng.range(0.32, 0.55), life: 0.55 });
      }
      me.rippleAcc += dt;
      if (me.rippleAcc >= 0.65) {
        me.rippleAcc -= 0.65;
        const rx = me.x + this.rng.range(-me.radius * 0.6, me.radius * 0.6);
        const rz = me.z + me.radius * 0.45;
        for (const wa of this.waters) {
          if (wa.contains(rx, rz, 0.18)) { wa.ripple(rx, rz, 0.42, this.time); break; }
        }
      }
    }
    this.surfaceView.update(surfaceDt, this.time, rain, snow);
    this.emotes.rise = c.environment.vfx.emotes.rise;
    this.emotes.life = c.environment.vfx.emotes.life;
    this.emotes.scale = c.environment.vfx.emotes.scale;
    this.emotes.update(dt, this.camera);
    this.ambient.update(dt, this.time, {
      bounds: this.bounds,
      night: this.night,
      storm: Math.max(rain, snow),
      creature: a0?.pos ?? null,
      bud: a0 ? a0.rig.budWorld : null,
      flowers: this.flowerTops,
      perches: this.birdPerches,
      heightAt: (x, z) => this.groundHeight(x, z),
      onChirp: (pos) => this.emotes.spawn('note', () => pos),
      onPerchShake: (pos) => {
        const prop = this.props.reduce<PropView | null>((best, p) => (!best || Math.hypot(p.slot.pos[0] - pos.x, p.slot.pos[2] - pos.z) < Math.hypot(best.slot.pos[0] - pos.x, best.slot.pos[2] - pos.z) ? p : best), null);
        if (prop && Math.hypot(prop.slot.pos[0] - pos.x, prop.slot.pos[2] - pos.z) < 0.8) this.touchProp(prop, 0.5);
      },
    }, this.height);
    // Wildlife: presentation-only; frozen while hidden like ambient life, and stands down in the effective world overview.
    const wildlifeEnv: WildlifeEnv = {
      night: this.night,
      storm: Math.max(rain, snow),
      overview: this.adaptive.report.overviewActive,
      quality: this.adaptive.effectScale,
      bounds: this.bounds,
      flowers: this.flowerTops,
      waters: this.wildlifeWaters,
      splash: this.wildlifeSplash,
    };
    this.wildlife.update(dt, this.time, wildlifeEnv);
    // Hearth fire is presentation-only: frozen while hidden, animated each presented tick with wind and night factor.
    this.hearth.update(dt, this.time, {
      windX: windVec.x, windZ: windVec.z, night: this.night,
      effectScale: this.adaptive.effectScale, particleScale: this.adaptive.particleScale,
    });
    }

    // passive points
    const sp = c.creature;
    // Capacity is a ceiling on earners: awake friends beyond the usable slots stay safe and animated, but produce no dew.
    const earners = this.mode === 'desktop' && !this.devCreatureRoster ? new Set(this.player.earningIds()) : null;
    const popup = this.ledger.tick(
      dt,
      this.agents.map((a) => ({ basePerMinute: earners && !earners.has(a.id) ? 0 : sp.economy.basePointsPerMinute, rarity: variantRarity(c, a.species, a.variant), joy: a.brain.needs.joy, sleeping: a.brain.sleeping })),
      Date.now(),
    );
    if (popup > 0 && a0 && presentation) {
      this.emotes.spawn('dew', () => a0.rig.headWorld);
    }
    if (popup > 0) this.emit('points', { gained: popup, total: this.ledger.state.points });
    this.player.tick();
    if (presentation) this.updateHybridLod();
  }

  /** Honest passive rate for offline reconciliation: the same earners the live tick counts (awake, inside the usable cap). */
  passiveRatePerMinute(): number {
    const base = this.content.creature.economy.basePointsPerMinute;
    if (this.mode === 'desktop' && !this.devCreatureRoster) return this.player.passiveRatePerMinute();
    return this.agents.reduce((s, a) => s + this.ledger.rateOf({ basePerMinute: base, rarity: variantRarity(this.content, a.species, a.variant), joy: 0, sleeping: false }), 0);
  }

  /**
   * Read-only logical/presentation snapshot for acceptance evidence: world time, rewards, creature positions and
   * animation clocks, environmental state and presentation work counters. Never mutates state.
   */
  logicalProbe(): Record<string, unknown> {
    const s = this.surface.summary();
    const weather = this.weather as unknown as { rain?: number; snow?: number; temperature?: number; wetness?: number; seasons?: Record<string, number> };
    return {
      at: Date.now(),
      worldTime: +this.time.toFixed(4),
      points: this.ledger.state.points,
      lifetime: +(this.ledger.state.lifetime ?? 0).toFixed(4),
      ratePerMinute: +(this.ledger.rate ?? 0).toFixed(4),
      hour: +this.clock.hour.toFixed(4),
      weather: {
        rain: weather.rain ?? null, snow: weather.snow ?? null, temperature: weather.temperature ?? null,
        wetness: weather.wetness ?? null,
      },
      surface: s,
      surfaceEvents: { ...this.surfaceEvents },
      agents: this.agents.map((a) => ({
        id: a.id, name: a.name, species: a.species,
        x: +a.pos.x.toFixed(4), y: +a.pos.y.toFixed(4), z: +a.pos.z.toFixed(4), yaw: +a.yaw.toFixed(4),
        simLevel: a.simLevel, baseClip: a.anim.baseClip, animationTime: +a.anim.time.toFixed(4),
        animEvaluations: a.animEvaluations, poseApplications: a.poseApplications,
        brain: { energy: +(a.brain.needs.energy ?? 0).toFixed(4), curiosity: +(a.brain.needs.curiosity ?? 0).toFixed(4), joy: +(a.brain.needs.joy ?? 0).toFixed(4) },
      })),
      particles: { alive: this.particles.count() },
      work: { ...this.work },
      graphics: { quality: this.graphicsQuality, source: this.graphicsSource, renderScale: this.graphics.renderScale, pixelRatio: this.renderer.getPixelRatio(), shadows: this.graphics.shadows, shadowMapSize: this.graphics.shadowMapSize },
    };
  }

  /**
   * Cause-and-effect counters (soak, diagnostics): leaves and petals that reached the ground, how many rang the pond,
   * how many the creature noticed; drinking sips and the ripples they made.
   */
  readonly causal = { landed: 0, rippled: 0, noticed: 0, sips: 0, sipRipples: 0 };

  /**
   * Get every shader and buffer the scene can need ready before the first frame. Things that only appear at some hour (the
   * night halo, the fireflies, the closed eyes) otherwise cost their first-use frame at that hour: measured at the first
   * dusk of a session, 527 ms when the bud light switched on (every lit shader recompiled: fixed by keeping the light at
   * intensity 0), then 121 ms for two programs, then 85 + 25 ms for the first draws of the halo and the fireflies (the
   * driver finishes compiling and the buffers upload at the first draw, not at compile()). three's compile() and render()
   * only see visible objects, so everything hidden is shown for one compile and one draw, then hidden and cleared again.
   * Returns how many programs the renderer holds afterwards and how long it took (ms).
   */
  prewarm(): { programs: number; ms: number } {
    const t0 = performance.now();
    const hidden: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    try {
      this.renderer.compile(this.scene, this.camera);
      this.renderer.render(this.scene, this.camera); // the driver links and the buffers upload at the first draw
      this.renderer.clear(); // nothing of this frame stays on the canvas
    } finally {
      for (const o of hidden) o.visible = false;
    }
    return { programs: this.renderer.info.programs?.length ?? 0, ms: +(performance.now() - t0).toFixed(1) };
  }

  /** A leaf or petal reached the ground: a ripple if it fell on water, and the creature may notice it. */
  private leafLanded(kind: 'leaf' | 'petal', x: number, y: number, z: number, deposit?: number): boolean {
    this.causal.landed++;
    const strength = this.leavesCfg.landRipple;
    let floated = false;
    if (this.nav?.cellAt(x, z)?.code === 'w') {
      for (const wa of this.waters) {
        if (!wa.contains(x, z, 0.02)) continue;
        if (strength > 0 && wa.ripple(x, z, strength, this.time)) this.causal.rippled++;
        floated = wa.land(kind, x, z, this.time); // the pond keeps it: it floats, drifts and fades (vfx.floating)
        break;
      }
    }
    if (deposit === undefined) for (const a of this.agents) if (a.perceive(kind, x, y, z)) this.causal.noticed++;
    if (floated) return true;
    const cell = this.surface.at(x, z);
    if (!cell || this.surface.profile(cell).kind === 'water') return false;
    this.surface.deposit(x, z, kind, deposit);
    return true;
  }

  /** Let one leaf (or petal) fall from `height` above (x, z): the Studio's way to prove a cause and its effect. */
  dropLeaf(x: number, z: number, opts: { height?: number; kind?: 'leaf' | 'petal'; color?: string } = {}): void {
    const kind = opts.kind ?? 'leaf';
    const colors = kind === 'petal' ? ['leaf_sakura_a', 'leaf_sakura_b'] : ['leaf_green_a', 'leaf_green_b'];
    const base = this.groundHeight(x, z) ?? 0;
    this.particles.emit(kind, new THREE.Vector3(x, base + (opts.height ?? 0.7), z), this.lib.color(opts.color ?? this.rng.pick(colors)), { life: this.leavesCfg.life });
  }

  groundHeight(x: number, z: number): number | undefined {
    const cell = this.surface?.at(x, z);
    if (!cell) return undefined;
    if (cell.code === 'w') return cell.y - this.content.standards.tile.waterDepth;
    return cell.y;
  }

  render(): void {
    this.adaptive.beforeRender();
    const t0 = performance.now();
    this.renderer.info.reset();
    this.gpu.begin();
    this.lights.prepareShadow(t0, this.time, this.content.environment.solar);
    if (this.silhouette) {
      this.overrideMat ??= new THREE.MeshBasicMaterial({ color: 0x1d1726 });
      this.scene.overrideMaterial = this.overrideMat;
      // flat ink: only the creature/props themselves; no sky, clouds or contact-shadow blobs
      const hidden: THREE.Object3D[] = [];
      this.sky.group.visible = false;
      for (const obj of [this.surfaceView.group, this.marine.group, this.wildlife.group, this.windSand.group, this.precipitation.group, this.particles.group, this.emotes.group, this.ambient.group, this.hearth.group]) {
        if (obj.visible) { obj.visible = false; hidden.push(obj); }
      }
      this.scene.traverse((o) => {
        if (o.visible && (o as THREE.Mesh).material === this.propFactory.blobMaterial) {
          o.visible = false;
          hidden.push(o);
        }
      });
      this.renderer.setClearColor(0xf4efe6, 1);
      this.renderer.render(this.scene, this.camera);
      for (const o of hidden) o.visible = true;
      this.sky.group.visible = true;
      this.scene.overrideMaterial = null;
      this.renderer.setClearColor(0x000000, 0);
      this.sky.setMode(this.sky.mode, this.content, this.lib, this.backdropKey);
    } else if (this.composer && this.adaptive.postEnabled) this.composer.render();
    else {
      const side = this.solarDebug?.options.sideView ? this.solarDebug.camera : null;
      this.updateSolarDebug();
      const view = side ?? this.camera;
      if ((this.adaptive.report.overviewActive && !this.graphics.overviewShadows) || !this.sunlight.render(this.renderer, this.scene, view, this.lights.sun, this.graphicsQuality)) {
        this.renderer.render(this.scene, view);
      }
    }
    this.gpu.end();
    this.stats.gpuMs = this.gpu.lastMs;
    this.stats.renderMs = performance.now() - t0;
    this.stats.calls = this.renderer.info.render.calls;
    this.stats.triangles = this.renderer.info.render.triangles;
  }

  /**
   * Render a frame and return a PNG data URL (works without preserveDrawingBuffer). `annotate` can draw
   * 2D overlays (labels) onto the finished frame; the live canvas is left untouched.
   */
  capture(annotate?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void): string {
    this.render();
    if (!annotate) return this.canvas.toDataURL('image/png');
    const out = document.createElement('canvas');
    out.width = this.canvas.width;
    out.height = this.canvas.height;
    const ctx = out.getContext('2d')!;
    ctx.drawImage(this.canvas, 0, 0);
    annotate(ctx, out.width, out.height);
    return out.toDataURL('image/png');
  }

  /**
   * Capture the ACTUAL rendered scene as a bounded, opaque JPEG data URL for the snapshot album (desktop only).
   * Never a fabricated image and never uploaded: the frame is drawn from the live canvas right now. Returns null
   * when nothing can be captured (non-desktop host, no 2D context, or a frame that cannot fit the size bound).
   */
  captureSceneSnapshot(maxWidth = 560, quality = 0.8): { dataUrl: string; width: number; height: number } | null {
    if (this.mode !== 'desktop') return null;
    try {
      this.render();
      const source = this.canvas;
      if (!source || source.width < 1 || source.height < 1) return null;
      const scale = Math.min(1, maxWidth / source.width);
      const width = Math.max(1, Math.round(source.width * scale));
      const height = Math.max(1, Math.round(source.height * scale));
      const out = document.createElement('canvas');
      out.width = width; out.height = height;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      // The desktop canvas is transparent; a warm paper backdrop keeps the JPEG opaque like the visible card.
      ctx.fillStyle = '#f4efe6';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(source, 0, 0, width, height);
      let q = Math.min(0.92, Math.max(0.4, quality));
      let data = out.toDataURL('image/jpeg', q);
      while (data.length > 140000 && q > 0.42) { q -= 0.07; data = out.toDataURL('image/jpeg', q); }
      return data.length <= 150000 ? { dataUrl: data, width, height } : null;
    } catch { return null; }
  }

  /** Where the triangles and draw calls go, by part of the scene (counted from the buffers; see src/render/diagnostics.ts) */
  diagnostics(): SceneDiagnostics {
    return sceneDiagnostics(
      this.scene,
      [
        [this.tileGroup, 'terrain (tiles, water, seams)'],
        [this.propGroup, 'props'],
        [this.scatter.group, 'ground scatter'],
        [this.agentGroup, 'creatures'],
        [this.precipitation.group, 'precipitation'],
        [this.surfaceView.group, 'surface responses'],
        [this.marine.group, 'marine life'],
        [this.windSand.group, 'wind-driven sand'],
        [this.particles.group, 'particles'],
        [this.emotes.group, 'emotes'],
        [this.ambient.group, 'ambient life'],
        [this.wildlife.group, 'wildlife'],
        [this.hearth.group, 'hearth glow'],
        [this.sky.group, 'sky'],
        [this.overlayGroup, 'studio overlays'],
      ],
      this.graphics.shadows,
    );
  }

  info(): Record<string, number> {
    const i = this.renderer.info;
    return {
      calls: this.stats.calls,
      triangles: this.stats.triangles,
      geometries: i.memory.geometries,
      textures: i.memory.textures,
      programs: i.programs?.length ?? 0,
      particles: this.particles.count(),
      emotes: this.emotes.count(),
      grass: this.scatter.counts.grass,
      flowers: this.scatter.counts.flowers,
      pebbles: this.scatter.counts.pebbles,
      props: this.props.length,
      tiles: this.tiles.length,
      walkable: this.nav?.walkableCount() ?? 0,
      pois: this.pois.length,
    };
  }

  /**
   * Read-only runtime snapshot for the Studio World Scalability Lab and reproducible benchmark exports (Bible 16 §11).
   * Runtime camera/adaptive/workload/GPU-estimate only; no game state is mutated.
   */
  runtimeProbe(): Record<string, unknown> {
    const cam = this.worldCamera.probe();
    const adaptive = this.adaptive.probe();
    const gpu = estimateGpuMemory(this.scene, this.graphics.shadows ? this.graphics.shadowMapSize : 0, this.scene.environment);
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (!this.breakdownCache || now - this.breakdownCache.at > 4000) {
      const d = this.diagnostics();
      this.breakdownCache = { at: now, rows: d.groups.map((g) => ({ label: g.label, triangles: g.triangles, shadowTriangles: g.shadowTriangles, drawCalls: g.drawCalls, meshes: g.meshes, instances: g.instances })), total: d.total };
    }
    const sum = this.surface.summary();
    return {
      at: Date.now(), now: +now.toFixed(1),
      world: { mode: this.habitats.length > 1 || this.chunks.length > 9 ? 'connected' : 'solo', habitats: this.habitats.length, tiles: this.chunks.length, props: this.props.length, waters: this.waters.length, creatures: this.agents.length },
      camera: cam, adaptive,
      chunks: this.chunks.map((c) => ({ id: c.id, habitatId: c.habitatId, visible: c.visible, bounds: [c.bounds.min.x, c.bounds.min.y, c.bounds.min.z, c.bounds.max.x, c.bounds.max.y, c.bounds.max.z], props: c.props.length })),
      habitats: this.habitats.map((h) => ({ id: h.id, label: h.label, tiles: h.tileIds.length, spawns: h.spawnTileIds.length, bounds: [h.bounds.min.x, h.bounds.min.y, h.bounds.min.z, h.bounds.max.x, h.bounds.max.y, h.bounds.max.z] })),
      workload: { agents: this.agents.length, physicalColliders: this.physical.layout.colliders.length, physicsHz: 1 / PHYSICS_DT, aiIntervals: this.agents.map((a) => ({ id: a.id, name: a.name, level: a.simLevel, aiInterval: a.aiInterval, pos: [+a.pos.x.toFixed(2), +a.pos.z.toFixed(2)] })) },
      renderer: { calls: this.stats.calls, triangles: this.stats.triangles, fps: +this.stats.fps.toFixed(2), frameMs: +this.stats.frameMs.toFixed(3), gpuMs: Number.isFinite(this.stats.gpuMs) ? +this.stats.gpuMs.toFixed(3) : null, pixelRatio: this.renderer.getPixelRatio(), geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures, programs: this.renderer.info.programs?.length ?? null },
      gpuEstimate: gpu,
      // Where the geometry goes: counted from visible mesh buffers (main pass; shadow triangles counted separately). Useful
      // to attribute measured bottlenecks to terrain/props/scatter/creatures; cached for 4 s so probes stay cheap.
      renderBreakdown: this.breakdownCache,
      surface: { wetness: sum.wetness, leaves: sum.leaves, snow: sum.snow },
      marine: { fish: this.marine.active, authored: this.marine.authoredCount },
      wildlife: this.wildlife.stats(),
      windSand: { grains: this.windSand.active, authored: this.windSand.authoredCount },
      points: this.ledger.state.points,
    };
  }

  dispose(): void {
    for (const t of this.tiles) disposeTile(t);
    for (const a of this.agents) {
      a.physical.dispose();
      a.rig.dispose();
    }
    this.physical.dispose();
    this.propFactory.dispose();
    this.ground.dispose();
    this.scatter.clear();
    this.particles.dispose();
    this.vegetation.dispose();
    this.precipitation.dispose();
    this.surfaceView.dispose();
    this.marine.dispose();
    this.windSand.dispose();
    this.surfaceAudio.dispose();
    this.emotes.dispose();
    this.ambient.clear();
    this.wildlife.dispose();
    this.hearth.dispose();
    this.sunlight.dispose();
    this.solarDebug?.dispose();
    this.rainbow.dispose();
    this.windStreaks.dispose();
    this.sky.dispose();
    this.lib.dispose();
    this.composer?.dispose();
    this.envMap?.dispose();
    this.bendTexture?.dispose();
    this.renderer.dispose();
  }
}

export { clamp, damp };
