import { clamp, hashString } from './rng.ts';
import type { Content } from './schema.ts';
import { rotateLocal, tileKey, type ResolvedTile } from './tiles.ts';

export type SurfaceConfig = Content['environment']['surfaces'];
export type SurfaceKind = SurfaceConfig['profiles'][string]['kind'];
export type SurfaceSeed = 'puddle' | 'leaves' | 'snow';
export type SurfaceDebug = 'off' | 'wetness' | 'water' | 'snow' | 'leaves' | 'deformation' | 'shelter';
export type MarkKind = 'snow' | 'mud' | 'wet' | 'soil';
export const CHANNEL = { wet: 0, water: 1, snow: 2, leaf: 3, petal: 4, deform: 5, grass: 6 } as const;
const STRIDE = 7;
const SAVED = CHANNEL.grass;
const MARK_LIMIT = 120;
const ORDINAL_SCALE = 255;
const NEIGHBORS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const FALLBACK = { kind: 'stone', retention: 0, softness: 0, snowGrip: 0, porosity: 0 } as const;
/**
 * H06 wind erosion on dry sand only. |horizontal wind| is normalised by SAND_WIND_SATURATION and capped at 1,
 * then scaled by SAND_WIND_BOOST: dry sand deformation recovery and dry sand footprint fade run at most
 * 1 + SAND_WIND_BOOST (1.6x) their authored rate. Still air (wind 0) is exactly the base rate; wet/saturated
 * sand, snow-covered sand and every non-sand profile keep the base rate.
 */
export const SAND_WIND_SATURATION = 0.2;
export const SAND_WIND_BOOST = 0.6;
export const SAND_DRY_WET_MAX = 0.15;
export const SAND_DRY_SNOW_MAX = 0.12;
/** What a contact outside the cell's height band returns: nothing is touched, marked or splashed. */
const NO_CONTACT: Omit<SurfaceContactResponse, 'kind'> = { splash: 0, powder: 0, dust: 0, leaves: 0, petals: 0, carry: 0 };

interface TileMemory {
  tile: ResolvedTile;
  start: number;
}
export interface SurfaceCell {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly code: string;
  readonly terrain: TileMemory;
  readonly canonicalIndex: number;
  readonly seed: number;
  readonly basin: number;
  sky: number;
}
export interface SurfaceMark {
  kind: MarkKind;
  cell: SurfaceCell;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  alpha: number;
}
type SavedMark = [kind: MarkKind, x: number, z: number, yaw: number, radius: number, alpha: number];
export interface SurfaceSnapshot {
  version: 1;
  cellsPerSide: number;
  tileSize: number;
  tiles: Record<string, { type: string; coverage: string; marks?: SavedMark[] }>;
}
export interface SurfaceContactResponse {
  kind: SurfaceKind;
  splash: number;
  powder: number;
  dust: number;
  leaves: number;
  petals: number;
  carry: number;
}

/** Sparse world lookup, packed state for occupied tiles only. State follows a tile in its authored orientation. */
export class SurfaceState {
  readonly cells: SurfaceCell[] = [];
  readonly data: Float32Array;
  readonly tileSize: number;
  readonly cellsPerSide: number;
  readonly cellSize: number;
  readonly marks: SurfaceMark[] = [];
  revision = 0;
  config: SurfaceConfig;
  private locations = new Map<string, TileMemory>();
  private neighbors: Int32Array;
  private drift: Float32Array;
  private markCursor = 0;
  private accumulator = 0;
  private active = false;

  constructor(content: Pick<Content, 'environment' | 'standards'>, tiles: readonly ResolvedTile[], snapshot?: SurfaceSnapshot) {
    this.config = content.environment.surfaces;
    this.tileSize = content.standards.tile.size;
    const n = this.cellsPerSide = content.standards.tile.cellsPerSide;
    const cs = this.cellSize = this.tileSize / n;
    const floor = tiles.reduce((y, tile) => Math.min(y, tile.origin[1]), Infinity);
    const half = (n - 1) * 0.5;
    for (const tile of tiles) {
      const terrain = { tile, start: this.cells.length };
      this.locations.set(tileKey(tile.placement.x, tile.placement.z), terrain);
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const [u, v] = rotateLocal(c - half, r - half, -tile.placement.rot);
        const canonicalIndex = (v + half) * n + u + half;
        const seed = hashString(`${tile.id}:${canonicalIndex}`) >>> 0;
        const basin = (0.42 + seed / 0xffffffff * 0.58) / (1 + Math.max(0, tile.origin[1] - floor) / cs);
        this.cells.push({ index: this.cells.length * STRIDE, x: tile.origin[0] + (c - half) * cs, y: tile.origin[1], z: tile.origin[2] + (r - half) * cs,
          code: tile.cells[r][c], terrain, canonicalIndex, seed, basin, sky: 1 });
      }
    }
    this.data = new Float32Array(this.cells.length * STRIDE);
    this.neighbors = new Int32Array(this.cells.length * 4).fill(-1);
    this.drift = new Float32Array(this.cells.length * 2);
    for (let i = 0; i < this.cells.length; i++) {
      const from = this.cells[i];
      for (let d = 0; d < NEIGHBORS.length; d++) {
        const [dx, dz] = NEIGHBORS[d];
        const to = this.at(from.x + dx * cs, from.z + dz * cs);
        if (to && to.y === from.y) this.neighbors[i * 4 + d] = to.index;
      }
    }
    if (!snapshot) {
      for (const p of this.config.initial) {
        const tile = tiles.find((t) => t.id === p.tile);
        if (!tile) continue;
        const terrain = this.locations.get(tileKey(tile.placement.x, tile.placement.z));
        if (!terrain) continue;
        for (let i = terrain.start; i < terrain.start + n * n; i++) {
          const cell = this.cells[i];
          if (cell.canonicalIndex !== p.cell) continue;
          this.seed(p.kind, cell.x, cell.z, p.amount);
          break;
        }
      }
    }
    this.restore(snapshot);
  }

  /**
   * The cell under (x, z). Pass `y` (a foot, a rain hit, a ripple) to ask for the cell of THAT level: a point farther than
   * `layerBand` above or below the surface belongs to another layer (a platform, a raised mound, a roof) and finds nothing,
   * so a stamp can never land on the level beneath or above it.
   */
  at(x: number, z: number, y?: number): SurfaceCell | undefined {
    const half = this.tileSize * 0.5;
    const gridX = Math.floor((x + half) / this.tileSize);
    const gridZ = Math.floor((z + half) / this.tileSize);
    const tile = this.locations.get(tileKey(gridX, gridZ));
    if (!tile) return;
    const c = Math.min(this.cellsPerSide - 1, Math.floor((x + half - tile.tile.origin[0]) / this.cellSize));
    const r = Math.min(this.cellsPerSide - 1, Math.floor((z + half - tile.tile.origin[2]) / this.cellSize));
    const cell = this.cells[tile.start + r * this.cellsPerSide + c];
    return y === undefined || Math.abs(y - cell.y) <= this.config.layerBand ? cell : undefined;
  }

  profile(cell: SurfaceCell): SurfaceConfig['profiles'][string] {
    return this.config.profiles[cell.code] ?? FALLBACK;
  }

  setShelter(exposure: (cell: SurfaceCell) => number): void {
    for (const cell of this.cells) cell.sky = clamp(exposure(cell), 0, 1);
    this.revision++;
  }

  deposit(x: number, z: number, kind: 'leaf' | 'petal', amount = this.config.leafDeposit): void {
    const cell = this.at(x, z);
    if (!cell || this.profile(cell).kind === 'water') return;
    const i = cell.index + CHANNEL[kind];
    this.data[i] = Math.min(1, this.data[i] + amount);
    this.changed();
  }

  seed(kind: SurfaceSeed, x: number, z: number, amount: number): boolean {
    const cell = this.at(x, z);
    if (!cell || this.profile(cell).kind === 'water') return false;
    const i = cell.index;
    const n = clamp(amount, 0, 1);
    const field = kind === 'puddle' ? CHANNEL.water : kind === 'leaves' ? CHANNEL.leaf : CHANNEL.snow;
    this.data[i + field] = n;
    if (kind === 'puddle') this.data[i + CHANNEL.wet] = Math.max(this.data[i + CHANNEL.wet], n);
    this.changed();
    return true;
  }

  /** A grounded foot or landing at (x, z). `y` is the support height reported by the physics probe: outside the cell's band nothing is stamped. */
  contact(cell: SurfaceCell, x: number, z: number, yaw: number, intensity: number, radius: number, carried: number, y?: number): SurfaceContactResponse {
    const d = this.data, i = cell.index, p = this.profile(cell), cfg = this.config;
    if (y !== undefined && Math.abs(y - cell.y) > cfg.layerBand) return { kind: p.kind, ...NO_CONTACT };
    const pack = d[i + CHANNEL.snow];
    const pool = d[i + CHANNEL.water];
    const wet = d[i + CHANNEL.wet];
    const splash = p.kind === 'water' ? 1 : pool >= cfg.puddleThreshold && pack < 0.24 ? pool : 0;
    const powder = pack > 0.13 ? pack : 0;
    const leaves = d[i + CHANNEL.leaf] * cfg.contacts.scatter * intensity;
    const petals = d[i + CHANNEL.petal] * cfg.contacts.scatter * intensity;
    const mud = p.softness * wet > 0.25;
    // Sand gives readable footprints without a new save-schema mark kind: dry sand stamps the existing 'soil'
    // mark (bare pit glyph), damp sand 'wet' and saturated sand 'mud' (the soft wet-print glyph); SurfaceView
    // picks lighter sand tints for those existing kinds from the palette. Low retention keeps standing water off it.
    const sand = p.kind === 'sand';
    const dampSand = sand && wet > 0.15;
    if (p.kind !== 'water') {
      d[i + CHANNEL.leaf] -= leaves;
      d[i + CHANNEL.petal] -= petals;
      const deform = cfg.contacts.deform * intensity * Math.max(pack, p.softness);
      d[i + CHANNEL.deform] = Math.min(1, d[i + CHANNEL.deform] + deform);
      if (powder) d[i + CHANNEL.snow] = Math.max(0, pack - deform * 0.12);
      if (p.kind === 'grass') d[i + CHANNEL.grass] = Math.min(1, d[i + CHANNEL.grass] + intensity);
      if (carried > 0.05) d[i + CHANNEL.wet] = Math.max(wet, carried * 0.55);
      if (!splash && (powder || mud || carried > 0.12 || p.kind === 'soil' || sand)) {
        const kind = powder ? 'snow' : mud ? 'mud' : carried > 0.12 || dampSand ? 'wet' : 'soil';
        this.addMark({ kind, cell, x, z, yaw, radius, alpha: clamp(0.35 + 0.65 * intensity, 0, 1) });
      }
      this.changed();
    }
    return { kind: p.kind, splash, powder, leaves, petals,
      dust: !powder && !splash && wet < 0.15 && (p.kind === 'soil' || sand) ? (1 - wet) * intensity : 0,
      carry: Math.max(carried, cfg.contacts.carry * Math.max(splash, mud ? wet : 0, powder * 0.15)) };
  }

  /**
   * `temperature` (°C) scales melt and evaporation; omitted it is the authored reference (`freezing + meltRange`), where both run at
   * their authored rate. Precipitation itself is never decided here: rain and snow are inputs.
   */
  advance(dt: number, rain: number, snow: number, windX: number, windZ: number, temperature?: number): void {
    if (!this.active && rain <= 0 && snow <= 0) return;
    this.accumulator += dt;
    const step = 1 / this.config.hz;
    const cfg = this.config;
    const warm = temperature === undefined ? 1 : (temperature - cfg.freezing) / cfg.meltRange;
    while (this.accumulator + 1e-9 >= step) {
      this.accumulator -= step;
      this.step(step, rain, snow, windX, windZ, clamp(warm, 0, 1.5), clamp(0.35 + 0.65 * warm, 0.35, 1.7));
    }
  }

  private step(dt: number, rain: number, snow: number, windX: number, windZ: number, meltScale: number, heat: number): void {
    const cfg = this.config, d = this.data, drift = this.drift;
    const wind = Math.hypot(windX, windZ);
    // Dry-sand wind erosion: 1x in still air, up to 1 + SAND_WIND_BOOST at |wind| >= SAND_WIND_SATURATION.
    const sandErosion = Number.isFinite(wind) ? Math.min(1, Math.max(0, wind) / SAND_WIND_SATURATION) * SAND_WIND_BOOST : 0;
    const drySandRate = 1 + sandErosion;
    const direction = Math.abs(windX) >= Math.abs(windZ) ? (windX >= 0 ? 0 : 2) : (windZ >= 0 ? 1 : 3);
    const transfer = Math.min(0.5, cfg.leafDrift * wind * dt);
    if (transfer > 0) drift.fill(0);
    let active = false;
    const recover = (x: number, amount: number) => Math.max(0, x - amount * dt);
    for (const cell of this.cells) {
      const p = this.profile(cell), i = cell.index;
      if (p.kind === 'water') continue;
      const snowInput = snow * p.snowGrip * cell.sky;
      const melt = Math.min(d[i + CHANNEL.snow], cfg.melt * meltScale * (1 - snow) * dt);
      const pack = d[i + CHANNEL.snow] = Math.min(1, d[i + CHANNEL.snow] - melt + cfg.snowfall * snowInput * dt);
      const rainInput = rain * cell.sky;
      // Fast layer: the surface film. Porous ground soaks it in and keeps it longer; stone sheds it quickly.
      const evaporation = cfg.evaporation * heat * (1.6 - 0.9 * p.porosity) * (1 - Math.max(rainInput, pack));
      const potential = cell.basin * p.retention;
      // Slow layer: standing water. Melt feeds it too, so a thaw leaves puddles behind, not just damp ground.
      const pool = d[i + CHANNEL.water];
      const level = d[i + CHANNEL.water] = pool <= potential && d[i + CHANNEL.wet] > 0.36 && rainInput > 0.08
        ? Math.min(potential, pool + cfg.pooling * rainInput * dt)
        : Math.min(Math.max(pool, potential), recover(pool, pool > potential ? cfg.draining : cfg.puddleDecay * heat * (1 - rainInput) * (0.6 + 0.4 * cell.sky)) + melt * 0.35);
      // A puddle keeps its own edge damp: wetness never falls below what the standing water still holds.
      const wet = d[i + CHANNEL.wet] = Math.min(1, Math.max(recover(d[i + CHANNEL.wet], evaporation) + cfg.wetting * rainInput * dt + melt * 0.7, level * 0.8));
      const leaf = d[i + CHANNEL.leaf] = recover(d[i + CHANNEL.leaf], cfg.leafDecay * (1 + wet));
      const petal = d[i + CHANNEL.petal] = recover(d[i + CHANNEL.petal], cfg.leafDecay * (1.8 + wet));
      const drySand = p.kind === 'sand' && wet < SAND_DRY_WET_MAX && pack < SAND_DRY_SNOW_MAX;
      // Wind only accelerates the dry-sand part of deformation recovery; snow refill and all other profiles are untouched.
      d[i + CHANNEL.deform] = recover(d[i + CHANNEL.deform], cfg.recovery * (1 - pack * 0.75) * (drySand ? drySandRate : 1) + snowInput * cfg.snowfall);
      d[i + CHANNEL.grass] = recover(d[i + CHANNEL.grass], cfg.grassRecovery);
      if (transfer > 0 && (leaf > 0.008 || petal > 0.008) && pack < 0.12) {
        const next = this.neighbors[i / STRIDE * 4 + direction];
        if (next >= 0 && this.profile(this.cells[next / STRIDE]).kind !== 'water') {
          const leafMove = Math.min(1 - d[next + CHANNEL.leaf], leaf * transfer * (1 - wet));
          const petalMove = Math.min(1 - d[next + CHANNEL.petal], petal * transfer * 1.45 * (1 - wet));
          const from = i / STRIDE * 2, to = next / STRIDE * 2;
          drift[from] -= leafMove; drift[to] += leafMove;
          drift[from + 1] -= petalMove; drift[to + 1] += petalMove;
        }
      }
      active ||= wet + pack + d[i + CHANNEL.water] + leaf + petal + d[i + CHANNEL.deform] + d[i + CHANNEL.grass] > 0;
    }
    if (transfer > 0) for (let i = 0; i < this.cells.length; i++) {
      const j = i * STRIDE;
      d[j + CHANNEL.leaf] = clamp(d[j + CHANNEL.leaf] + drift[i * 2], 0, 1);
      d[j + CHANNEL.petal] = clamp(d[j + CHANNEL.petal] + drift[i * 2 + 1], 0, 1);
    }
    for (const mark of this.marks) {
      if (mark.kind === 'snow') {
        // A print stays until something fills it: new snow (refill, world-anchored, under cover it never happens) or a thaw.
        const fill = cfg.refill * snow * mark.cell.sky * dt;
        mark.alpha = Math.max(0, mark.alpha - fill - cfg.melt * meltScale * (1 - snow) * dt * 0.8);
        mark.radius *= 1 - 0.4 * fill;
        active ||= mark.alpha > 0 && (snow > 0 || meltScale > 0);
        continue;
      } else {
        // wet prints fade slower than the rain that made them, so a trail survives a shower and dries after it
        let fade = mark.kind === 'wet' ? 1.6 + 2.4 * rain : 0.9 + 2.6 * rain * mark.cell.sky;
        // Dry sand footprints (the shared 'soil' glyph on a dry sand cell) erode up to 1 + SAND_WIND_BOOST faster in
        // moving air. Wet/mud prints, snow-filled cells, non-sand soil and still air keep the authored fade exactly.
        if (mark.kind === 'soil' && sandErosion > 0 && this.profile(mark.cell).kind === 'sand') {
          const ci = mark.cell.index;
          if (d[ci + CHANNEL.wet] < SAND_DRY_WET_MAX && d[ci + CHANNEL.snow] < SAND_DRY_SNOW_MAX) fade *= drySandRate;
        }
        mark.alpha = recover(mark.alpha, fade / cfg.trackLife);
      }
      active ||= mark.alpha > 0;
    }
    this.active = active;
    this.revision++;
  }

  private changed(): void { this.active = true; this.revision++; }

  private addMark(mark: SurfaceMark): void {
    this.marks[this.markCursor] = mark;
    this.markCursor = (this.markCursor + 1) % MARK_LIMIT;
  }

  summary(): { wetness: number; water: number; snow: number; leaves: number; deformation: number } {
    let wetness = 0, water = 0, snow = 0, leaves = 0, deformation = 0, count = 0;
    for (const cell of this.cells) {
      if (this.profile(cell).kind === 'water') continue;
      const d = this.data, i = cell.index;
      wetness += d[i]; water += d[i + CHANNEL.water]; snow += d[i + CHANNEL.snow];
      leaves += Math.min(1, d[i + CHANNEL.leaf] + d[i + CHANNEL.petal]); deformation += d[i + CHANNEL.deform]; count++;
    }
    const n = Math.max(1, count);
    return { wetness: wetness / n, water: water / n, snow: snow / n, leaves: leaves / n, deformation: deformation / n };
  }

  snapshot(): SurfaceSnapshot {
    const snapshot: SurfaceSnapshot = { version: 1, cellsPerSide: this.cellsPerSide, tileSize: this.tileSize, tiles: Object.create(null) };
    const block = new Array<string>(this.cellsPerSide ** 2 * SAVED);
    for (const terrain of this.locations.values()) {
      let occupied = false;
      for (let k = 0; k < this.cellsPerSide ** 2; k++) {
        const cell = this.cells[terrain.start + k];
        for (let ch = 0; ch < SAVED; ch++) {
          const byte = Math.round(this.data[cell.index + ch] * ORDINAL_SCALE);
          block[cell.canonicalIndex * SAVED + ch] = byte.toString(16).padStart(2, '0');
          occupied ||= byte > 0;
        }
      }
      if (occupied) snapshot.tiles[terrain.tile.id] = { type: terrain.tile.typeId, coverage: block.join('') };
    }
    for (const mark of this.marks) {
      if (mark.alpha < 1 / ORDINAL_SCALE) continue;
      const tile = mark.cell.terrain.tile;
      const [x, z] = rotateLocal(mark.x - tile.origin[0], mark.z - tile.origin[2], -tile.placement.rot);
      const saved = snapshot.tiles[tile.id] ??= { type: tile.typeId, coverage: '00'.repeat(block.length) };
      const round = (v: number) => Math.round(v * 1000) / 1000;
      (saved.marks ??= []).push([mark.kind, round(x), round(z), round(mark.yaw + tile.placement.rot * Math.PI / 2), round(mark.radius), round(mark.alpha)]);
    }
    return snapshot;
  }

  private restore(snapshot: SurfaceSnapshot | undefined): void {
    if (snapshot?.version !== 1 || snapshot.cellsPerSide !== this.cellsPerSide || snapshot.tileSize !== this.tileSize || !snapshot.tiles) return;
    const blockSize = this.cellsPerSide ** 2 * SAVED * 2;
    for (const terrain of this.locations.values()) {
      const tile = terrain.tile;
      const saved = snapshot.tiles[tile.id];
      if (saved?.type !== tile.typeId || typeof saved.coverage !== 'string' || saved.coverage.length !== blockSize || !/^[0-9a-f]+$/i.test(saved.coverage)) continue;
      for (let k = 0; k < this.cellsPerSide ** 2; k++) {
        const cell = this.cells[terrain.start + k];
        if (this.profile(cell).kind === 'water') continue;
        for (let ch = 0; ch < SAVED; ch++) {
          const p = (cell.canonicalIndex * SAVED + ch) * 2;
          this.data[cell.index + ch] = parseInt(saved.coverage.slice(p, p + 2), 16) / ORDINAL_SCALE;
        }
      }
      if (Array.isArray(saved.marks)) for (let i = 0; i < Math.min(MARK_LIMIT, saved.marks.length); i++) {
        const item = saved.marks[i];
        if (!Array.isArray(item) || item.length !== 6) continue;
        const [kind, u, v, yaw, radius, alpha] = item;
        if (!(kind === 'snow' || kind === 'mud' || kind === 'wet' || kind === 'soil') || ![u, v, yaw, radius, alpha].every(Number.isFinite)) continue;
        if (radius <= 0 || radius > this.tileSize || alpha <= 0 || alpha > 1) continue;
        const [dx, dz] = rotateLocal(u, v, tile.placement.rot);
        const x = dx + tile.origin[0], z = dz + tile.origin[2];
        const cell = this.at(x, z);
        if (cell?.terrain !== terrain || this.profile(cell).kind === 'water') continue;
        this.addMark({ kind, cell, x, z, yaw: yaw - tile.placement.rot * Math.PI / 2, radius, alpha });
      }
      this.changed();
    }
  }
}
