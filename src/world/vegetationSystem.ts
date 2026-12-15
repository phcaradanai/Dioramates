/**
 * Living vegetation (P03 WP4): the plants of a diorama as sources of falling leaves and petals and as carriers of snow.
 *
 *   - every tree, bush and flower patch is a source; a gust front passing over it makes it let go of a burst of leaves or petals
 *     (and the old slow trickle still runs, faster in a gust);
 *   - settled litter on the ground is picked up again by a gust (`LitterLift`) and kicked by creatures (WP3 contacts);
 *   - snow loads on the sources while it snows and melts when it is warm (`FoliageSnow`, sampled by the shared material);
 *   - a gust, a creature walking through a plant or a bump shakes snow off: a puff of powder at the crown (`EnvEvent.snowRelease`,
 *     rate-limited) and a small snow deposit on the ground below it;
 *   - a plant whose visual recipe carries authored anchors sheds from those actual attachments instead of its crown bounds:
 *     the recipe's rest positions (leaf-fall, petal-fall, snow-accumulation, rain-drip) are transformed once by the placed
 *     transform (position, yaw, scale) at build, never per frame, and a plant without anchors keeps the procedural crown;
 *   - after the rain has moved on, a canopy that was rained on sheds bounded drips from its rain-drip tips (`EnvEvent.drip`,
 *     the same event and pooled splash path a soaked coat uses). A dry or snow-covered canopy stays quiet.
 *
 * No physics body per leaf: the particles are the pooled instances of `Particles` and what rests is the `SurfaceState` field.
 */
import * as THREE from 'three';
import type { FoliageT } from '../core/envSchema.ts';
import type { Content, ObjectDefT } from '../core/schema.ts';
import { EnvEvent, type EnvEventBus } from '../core/envEvents.ts';
import { FoliageSnow, type FoliageSource } from '../core/foliage.ts';
import { GustBurst, LitterLift, depositSnow, type LiftTarget } from '../core/litter.ts';
import { clamp } from '../core/rng.ts';
import { makeWindSample, type WindField } from '../core/wind.ts';
import type { SurfaceState } from '../core/surfaces.ts';
import type { ImpostorRecipe } from '../render/impostor.ts';
import type { PropView } from '../render/props.ts';
import type { WorldUniforms } from '../render/materials.ts';

type LeavesT = Content['environment']['vfx']['leaves'];

/** The categories that carry snow and shed leaves or petals, with the most snow each holds (a flower holds less than a crown). */
const CAPACITY: Record<string, number> = { tree: 1, bush: 0.9, flower: 0.8 };
/** Share of the gust burst a category lets go of. */
const BURST_SHARE: Record<string, number> = { tree: 1, bush: 0.6, flower: 0.5 };
/** Walking within this share of a plant's radius shakes it. */
const BUMP_REACH = 0.85;
const BUMP_SPEED = 0.08;
/** Rain above this counts as falling (the weather's own dry-envelope threshold, `WET_EPS`). */
const RAIN_EPS = 0.02;

/** Authored recipe anchors of an object, rest positions in the object's own metres. Read-only; `src/render/visual.ts` owns the cache. */
export type AnchorSource = (def: ObjectDefT) => ReadonlyArray<ImpostorRecipe['anchors'][number]> | undefined;

export interface Plant {
  prop: PropView;
  index: number;
  x: number;
  z: number;
  radius: number;
  /** How close (m) a creature must come to shake it: a bush or flower patch over its whole spread, a tree at its trunk. */
  reach: number;
  /** Where that reach is measured from (the trunk for a tree, the spread's centre otherwise). */
  bumpX: number;
  bumpZ: number;
  top: number;
  emits: boolean;
  acc: number;
  /** Authored leaf-fall/petal-fall attachments, world metres, stride 4 (x, y, z, radius); null = procedural crown fallback. */
  fall: Float32Array | null;
  /** The particle kind `fall` emits: the anchor's own kind, which overrides the content default. */
  fallKind: 'leaf' | 'petal';
  /** Authored snow-accumulation caps, world metres, stride 4; null = the crown-bounds release position. */
  caps: Float32Array | null;
  /** Authored rain-drip tips, world metres, stride 4; null = the canopy never drips. */
  drips: Float32Array | null;
}

/** What the world gives the system each frame. */
export interface VegetationFrame {
  dt: number;
  time: number;
  wind: WindField;
  /** Season weights 0..1 */
  spring: number;
  summer: number;
  autumn: number;
  /** Snowfall 0..1, rain 0..1 and air temperature (°C). */
  snow: number;
  rain: number;
  /** The weather's drying envelope: 1 right after precipitation stops, easing to 0 over `weather.drying.seconds`. */
  drying: number;
  temperature: number;
  /** Quality scale 0..1 of the particle tier. */
  quality: number;
  agents: ReadonlyArray<{ pos: THREE.Vector3; speed: number }>;
  random(): number;
}

/** What the system needs the world to do (kept out of here: it owns the pools, the colours and the ground). */
export interface VegetationHost {
  /** The ground field of the scene as it is now (it is replaced when the diorama rebuilds). */
  surface(): SurfaceState;
  /** Let one leaf or petal go from the plant: at an authored attachment (x, y, z) when the recipe has one, else the crown fallback. */
  spawn(prop: PropView, kind: 'leaf' | 'petal', x?: number, y?: number, z?: number): void;
  /** Let one lifted litter particle into the air from a ground cell; false when the pool is full. */
  lift(kind: 'leaf' | 'petal', x: number, y: number, z: number, amount: number): boolean;
  /** White puff of powder at the crown. */
  puff(x: number, y: number, z: number, count: number, size: number, spread: number): void;
}

export class VegetationSystem implements LiftTarget {
  readonly snow: FoliageSnow;
  readonly burst = new GustBurst();
  readonly lift = new LitterLift();
  plants: Plant[] = [];
  texture: THREE.DataTexture | null = null;
  /** Counters for the evidence scripts and tests. */
  readonly stats = { released: 0, droppedByRate: 0, detached: 0, bumped: 0, groundSnow: 0, drips: 0 };
  private foliage: FoliageT;
  private leaves: LeavesT;
  /** Drips per second at full drip strength once the rain has stopped (`creatureWeather.dripPerSecond`, the one authored drip rate). */
  private dripRate: number;
  /** Drip carries, one per plant, so emission stays bounded like the creature coats' own drips. */
  private dripAcc = new Float32Array(0);
  /** True while the precipitation that just fell or is falling was rain: only a rained-on canopy ever drips. */
  private afterRain = false;
  private readonly anchors: AnchorSource;
  private readonly host: VegetationHost;
  private readonly bus: EnvEventBus;
  private readonly sample = makeWindSample();
  private bucket = 0;
  private revision = -1;
  private uniforms: WorldUniforms | null = null;
  private frame: VegetationFrame | null = null;

  constructor(foliage: FoliageT, leaves: LeavesT, dripPerSecond: number, host: VegetationHost, bus: EnvEventBus, anchors: AnchorSource) {
    this.host = host;
    this.bus = bus;
    this.foliage = foliage;
    this.leaves = leaves;
    this.dripRate = dripPerSecond;
    this.anchors = anchors;
    this.snow = new FoliageSnow(foliage);
  }

  configure(foliage: FoliageT, leaves: LeavesT, dripPerSecond: number): void {
    this.foliage = foliage;
    this.leaves = leaves;
    this.dripRate = dripPerSecond;
    this.snow.configure(foliage);
  }

  /**
   * (Re)build the plant list from the props and size the snow texture to the diorama footprint. A plant that stayed where it was
   * keeps its snow. `bounds` is [minX, minZ, maxX, maxZ].
   */
  build(props: readonly PropView[], bounds: readonly [number, number, number, number], uniforms: WorldUniforms): void {
    this.uniforms = uniforms;
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const at = new THREE.Vector3();
    const sources: FoliageSource[] = [];
    const plants: Plant[] = [];
    props.forEach((prop, index) => {
      const category = prop.def.category;
      if (CAPACITY[category] === undefined) return;
      prop.group.updateWorldMatrix(true, true);
      box.makeEmpty();
      for (const m of prop.pickables) box.expandByObject(m);
      if (box.isEmpty()) box.setFromObject(prop.group);
      box.getSize(size);
      const radius = Math.max(0.12, Math.max(size.x, size.z) * 0.5 * 0.95);
      // a tree's snow sits on its crown; the trunk below the first third of the height stays bare
      const base = category === 'tree' ? box.min.y + size.y * 0.35 : box.min.y;
      const parts = prop.def.variants[prop.variant]?.particles ?? prop.def.particles;
      // authored attachments (recipe anchors): the rest positions transformed once here by the placed transform
      // (position, yaw, scale), never per frame. Only the WP4 kinds are read; anything else is left alone.
      const leafFall: number[] = [], petalFall: number[] = [], caps: number[] = [], drips: number[] = [];
      const anchors = this.anchors(prop.def);
      if (anchors) {
        const scale = prop.slot.scale;
        for (const a of anchors) {
          if (a.position?.length !== 3) continue;
          const dst = a.kind === 'leaf-fall' ? leafFall : a.kind === 'petal-fall' ? petalFall
            : a.kind === 'snow-accumulation' ? caps : a.kind === 'rain-drip' ? drips : null;
          if (!dst) continue;
          at.set(a.position[0], a.position[1], a.position[2]).applyMatrix4(prop.group.matrixWorld);
          dst.push(at.x, at.y, at.z, a.radius * scale);
        }
      }
      // the anchor's own kind wins over the content default: petal-fall anchors on a leaf-typed object emit petals
      const petalWins = petalFall.length > 0 && (leafFall.length === 0 || parts?.kind === 'petal');
      plants.push({
        prop, index, x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, radius, top: box.max.y,
        bumpX: category === 'tree' ? prop.slot.pos[0] : (box.min.x + box.max.x) / 2,
        bumpZ: category === 'tree' ? prop.slot.pos[2] : (box.min.z + box.max.z) / 2,
        reach: category === 'tree' ? (prop.def.footprint?.radius ?? 0.25) + 0.15 : radius * BUMP_REACH,
        emits: !!parts && (parts.kind === 'leaf' || parts.kind === 'petal') && parts.rate > 0, acc: 0.5,
        fall: petalWins ? Float32Array.from(petalFall) : leafFall.length ? Float32Array.from(leafFall) : null,
        fallKind: petalWins ? 'petal' : 'leaf',
        caps: caps.length ? Float32Array.from(caps) : null,
        drips: drips.length ? Float32Array.from(drips) : null,
      });
      sources.push({ x: plants[plants.length - 1].x, z: plants[plants.length - 1].z, radius, base, top: box.max.y, capacity: CAPACITY[category] ?? 0.8 });
    });
    this.plants = plants;
    this.dripAcc = new Float32Array(plants.length);
    this.burst.resize(plants.length);
    const [x0, z0, x1, z1] = bounds;
    this.snow.setBounds(x0, z0, x1, z1);
    this.snow.setSources(sources);
    this.upload();
  }

  /** Index of the plant `prop` in `plants`, or -1. */
  plantOf(prop: PropView): number {
    return this.plants.findIndex((p) => p.prop === prop);
  }

  private upload(): void {
    const u = this.uniforms;
    if (!u) return;
    const s = this.snow;
    if (!this.texture || this.texture.image.width !== s.cols || this.texture.image.height !== s.rows) {
      this.texture?.dispose();
      const tex = new THREE.DataTexture(s.data, s.cols, s.rows, THREE.RGBAFormat, THREE.UnsignedByteType);
      tex.minFilter = tex.magFilter = THREE.LinearFilter;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = false;
      this.texture = tex;
      u.uFoliageSnow.value = tex;
    } else this.texture.image.data = s.data;
    this.texture.needsUpdate = true;
    this.revision = s.revision;
    u.uFoliageRect.value.set(s.x0, s.z0, 1 / (s.cols * s.cell), 1 / (s.rows * s.cell));
  }

  // ── LiftTarget (gust pick-up of settled litter)
  emit(kind: 'leaf' | 'petal', x: number, y: number, z: number, amount: number): boolean {
    return this.host.lift(kind, x, y, z, amount);
  }
  gust(x: number, z: number): number {
    return this.frame ? this.frame.wind.sample(x, z, this.sample).gust : 0;
  }
  random(): number {
    return this.frame ? this.frame.random() : 0.5;
  }

  /** Share of a gust burst this season gives a plant that sheds `kind`; 0 when the season sheds none of it. */
  private seasonScale(kind: 'leaf' | 'petal', f: VegetationFrame): { rate: number; scale: number } {
    const rate = kind === 'petal' ? 0.1 + 2 * f.spring : 0.22 + 2.8 * f.autumn + 0.22 * f.summer;
    return { rate, scale: rate > 0.01 ? clamp(0.5 + 0.25 * rate, 0.5, 1) : 0 };
  }

  update(f: VegetationFrame): void {
    this.frame = f;
    const { dt } = f;
    const leaves = this.leaves, wind = f.wind;
    this.bucket = Math.min(this.foliage.snow.perSecond, this.bucket + this.foliage.snow.perSecond * dt);

    for (let i = 0; i < this.plants.length; i++) {
      const p = this.plants[i];
      const gust = wind.sample(p.x, p.z, this.sample).gust;
      const category = p.prop.def.category;
      const parts = p.prop.def.variants[p.prop.variant]?.particles ?? p.prop.def.particles;
      if (p.emits && parts && (parts.kind === 'leaf' || parts.kind === 'petal')) {
        const kind: 'leaf' | 'petal' = p.fall ? p.fallKind : parts.kind;
        const { rate: season, scale } = this.seasonScale(kind, f);
        // the old trickle (faster in a gust) …
        const rate = (parts.rate / 60) * season * leaves.rateScale * (0.6 + gust * 2.2) * f.quality;
        p.acc += rate * dt;
        while (p.acc >= 1) {
          this.emitOne(p, kind, f.random);
          p.acc -= 1;
        }
        // … and the burst a gust front tears off
        const n = this.burst.step(i, gust, dt, leaves, scale * (BURST_SHARE[category] ?? 0.5) * f.quality, f.random());
        for (let k = 0; k < n; k++) this.emitOne(p, kind, f.random);
        this.stats.detached += n;
      }
      // a loaded crown in a hard gust shakes some snow off by itself
      if (gust >= this.foliage.snow.gustThreshold) this.shake(i, this.foliage.snow.gustRelease / this.foliage.snow.shakeRelease);
    }

    // creatures pushing through a plant shake it
    for (const a of f.agents) {
      if (a.speed < BUMP_SPEED) continue;
      for (let i = 0; i < this.plants.length; i++) {
        const p = this.plants[i];
        if (a.pos.y > p.top) continue;
        const reach = p.reach;
        const dx = a.pos.x - p.bumpX, dz = a.pos.z - p.bumpZ;
        if (dx * dx + dz * dz > reach * reach) continue;
        if (this.shake(i, Math.min(1, 0.45 + a.speed))) this.stats.bumped++;
      }
    }

    // canopy drips (authored rain-drip tips only): a crown the rain soaked keeps shedding drops while the world
    // dries, at the authored drip rate; a dry crown or a snow-covered one stays quiet
    if (f.rain > RAIN_EPS) this.afterRain = true;
    else if (f.snow > RAIN_EPS) this.afterRain = false;
    const drip = this.afterRain && f.rain < RAIN_EPS ? f.drying : 0;
    if (drip > 0) for (let i = 0; i < this.plants.length; i++) {
      const tips = this.plants[i].drips;
      if (!tips) continue;
      this.dripAcc[i] += drip * this.dripRate * dt;
      if (this.dripAcc[i] < 1) continue;
      this.dripAcc[i] -= 1;
      const j = Math.floor(f.random() * (tips.length / 4)) * 4;
      this.bus.push(EnvEvent.drip, tips[j], tips[j + 1], tips[j + 2], drip * 0.5, 0, i);
      this.stats.drips++;
    }

    // snow fills and melts; the texture is re-uploaded only when the grid was rebuilt
    const warm = clamp((f.temperature - this.foliage.snow.thawFrom) / this.foliage.snow.thawRange, 0, 1.5);
    this.snow.step(dt, f.snow, warm);
    if (this.snow.revision !== this.revision) this.upload();

    // a gust picks settled litter off the ground
    this.lift.step(dt, this.host.surface(), leaves, this);
  }

  /**
   * Shake plant `i` with `strength` 0..1: its snow load drops by `shakeRelease × strength` (the local mask retreats at the next
   * grid rebuild) and `EnvEvent.snowRelease` is queued; the world's handler (`onSnowEvent`) makes the puff and the ground deposit.
   * False when nothing fell: no load, still settling, or the release budget for this second is spent (the load then stays).
   */
  shake(i: number, strength: number): boolean {
    const c = this.foliage.snow;
    const p = this.plants[i];
    if (!p || this.snow.load[i] < c.minLoad) return false;
    if (this.bucket < 1) {
      this.stats.droppedByRate++;
      return false;
    }
    const mass = this.snow.release(i, c.shakeRelease * clamp(strength, 0, 1));
    if (mass <= 0) return false;
    this.bucket -= 1;
    this.stats.released++;
    this.bus.push(EnvEvent.snowRelease, p.x, p.top, p.z, mass, 0, i);
    return true;
  }

  /** `EnvEvent.snowRelease` (a = mass released, source = plant index): the powder puff at the crown and the snow that lands below. */
  readonly onSnowEvent = (_x: number, _y: number, _z: number, mass: number, _b: number, source: number): void => {
    const p = this.plants[source];
    if (!p) return;
    const surface = this.host.surface();
    const c = this.foliage.snow;
    // authored snow caps: the powder bursts at the branch cap that actually held the snow, and the deposit ring follows it
    const caps = p.caps;
    if (caps) {
      const j = Math.floor((this.frame ? this.frame.random() : 0.5) * (caps.length / 4)) * 4;
      const cx = caps[j], cy = caps[j + 1], cz = caps[j + 2], cr = caps[j + 3];
      const count = Math.max(1, Math.round(c.puffCount * (0.4 + 0.6 * mass)));
      this.host.puff(cx, cy, cz, count, c.puffSize * (0.6 + 0.5 * mass), cr * 0.7);
      const per = (c.groundDeposit * mass) / c.groundSpots;
      for (let k = 0; k < c.groundSpots; k++) {
        const a = (k / c.groundSpots) * Math.PI * 2 + cx * 3.1;
        const r = cr * (0.25 + 0.5 * ((k * 0.618 + cz) % 1));
        if (depositSnow(surface, cx + Math.cos(a) * r, cz + Math.sin(a) * r, per)) this.stats.groundSnow += per;
      }
      return;
    }
    // crown-bounds fallback for objects without authored caps
    const count = Math.max(1, Math.round(c.puffCount * (0.4 + 0.6 * mass)));
    this.host.puff(p.x, p.top - (p.top - p.prop.slot.pos[1]) * 0.18, p.z, count, c.puffSize * (0.6 + 0.5 * mass), p.radius * 0.7);
    const per = (c.groundDeposit * mass) / c.groundSpots;
    for (let k = 0; k < c.groundSpots; k++) {
      const a = (k / c.groundSpots) * Math.PI * 2 + p.x * 3.1;
      const r = p.radius * (0.25 + 0.5 * ((k * 0.618 + p.z) % 1));
      if (depositSnow(surface, p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, per)) this.stats.groundSnow += per;
    }
  }

  /** Let one leaf or petal go from plant `p`'s crown: at an authored attachment when the recipe has them, else the host's crown fallback. */
  private emitOne(p: Plant, kind: 'leaf' | 'petal', rnd: () => number): void {
    const a = p.fall;
    if (!a) { this.host.spawn(p.prop, kind); return; }
    const j = Math.floor(rnd() * (a.length / 4)) * 4;
    const radius = a[j + 3];
    const ang = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * radius;
    this.host.spawn(p.prop, kind, a[j] + Math.cos(ang) * rr, a[j + 1], a[j + 2] + Math.sin(ang) * rr);
  }

  /** Let `n` leaves or petals go from plant `i` (a touch or a landing bump): authored attachments where it has them. */
  release(i: number, n: number): void {
    const p = this.plants[i];
    if (!p) return;
    const parts = p.prop.def.variants[p.prop.variant]?.particles ?? p.prop.def.particles;
    if (!parts || (parts.kind !== 'leaf' && parts.kind !== 'petal')) return;
    const rnd = this.frame ? this.frame.random : Math.random;
    const kind: 'leaf' | 'petal' = p.fall ? p.fallKind : parts.kind;
    for (let k = 0; k < n; k++) this.emitOne(p, kind, rnd);
  }

  dispose(): void {
    this.texture?.dispose();
    this.texture = null;
  }
}
