/**
 * Modular tile meshes (Bible 04). Geometry is generated from the tile standard + each tile's rotated
 * surface cells, so any arrangement the Studio produces renders without hand-made meshes.
 *
 * Per tile:  grass cap (soft extruded slab, pond opening punched through) on a soil body that reaches
 * the shared base plane; pond tiles add a sandy shelf, a dark bed and a WaterSurface; path cells get
 * stepping stones.
 */
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import { owningHabitat } from '../core/worldLayout.ts';
import { atmosphereFloating } from '../core/atmosphere.ts';
import { type ResolvedTile, cellCenterLocal, cellSize, rotateLocal, waterOpenEdges, waterRect } from '../core/tiles.ts';
import { pondProfile, tileWaterLayout, type Rect2D, type TileWaterLayout } from '../core/physical.ts';
import { Rng, hashString } from '../core/rng.ts';
import { terrainMaterialKey, tintTerrainVertices } from './terrainFinish.ts';
import { bakeAO, discGeo, ensureColor, mergeAll, roundedBoxGeo, roundedRectHole, roundedRectPath, setSway, softSlab } from './geometry.ts';
import type { MaterialLibrary } from './materials.ts';
import { CAUSTIC_DEFAULTS, ICE_DEFAULTS, WaterSurface, type WaterParams } from './water.ts';
import { buildLavaSurface, hexToUnit, lavaColors, lavaOpenSides, lavaRect, type LavaSurface } from './lava.ts';

export interface TileView {
  id: string;
  group: THREE.Group;
  /** meshes used for picking the tile in the Studio */
  pickables: THREE.Mesh[];
  water?: WaterSurface;
  /** animated lava surface of a closed lava pool (ADR 0078, provisional) */
  lava?: LavaSurface;
}

function shapeRect(x0: number, z0: number, x1: number, z1: number, r: number): THREE.Shape {
  // shape space: x = world x, y = -world z
  const s = new THREE.Shape();
  roundedRectPath(s, x0, -z1, x1 - x0, z1 - z0, r);
  return s;
}

function holeRect(x0: number, z0: number, x1: number, z1: number, r: number): THREE.Path {
  return roundedRectHole(x0, -z1, x1 - x0, z1 - z0, r);
}

/**
 * Canonical North-open (z = -half, shape y = +half) CCW cap shape for a single-open-edge water tile
 * (`spring_source` or `pond_inlet`). Caller rotates the resulting slab geometry to match the open edge.
 */
function northOpenCapShape(half: number, outerR: number, neckHalfX: number, basinHalfX: number, backZ: number, basin: boolean): THREE.Shape {
  const s = new THREE.Shape();
  const R = Math.min(outerR, (half - neckHalfX) * 0.45);
  const tr = Math.min(0.11, (half - neckHalfX) * 0.35);
  const yBack = -backZ; // shape y = -world z
  const ir = basin ? Math.min(0.42, basinHalfX * 0.65) : Math.min(0.16, neckHalfX * 0.35);
  const yNeck = 0.48; // where the inlet neck widens into the circular basin (z = -0.48)

  s.moveTo(-half + R, -half);
  s.lineTo(half - R, -half);
  s.quadraticCurveTo(half, -half, half, -half + R);
  s.lineTo(half, half - R);
  s.quadraticCurveTo(half, half, half - R, half);
  s.lineTo(neckHalfX + tr, half);
  s.quadraticCurveTo(neckHalfX, half, neckHalfX, half - tr);
  if (basin && basinHalfX > neckHalfX + 0.01) {
    s.lineTo(neckHalfX, yNeck);
    s.bezierCurveTo(neckHalfX, yNeck - 0.14, basinHalfX, yNeck - 0.06, basinHalfX, yNeck - 0.22);
    s.lineTo(basinHalfX, yBack + ir);
    s.quadraticCurveTo(basinHalfX, yBack, basinHalfX - ir, yBack);
    s.lineTo(-basinHalfX + ir, yBack);
    s.quadraticCurveTo(-basinHalfX, yBack, -basinHalfX, yBack + ir);
    s.lineTo(-basinHalfX, yNeck - 0.22);
    s.bezierCurveTo(-basinHalfX, yNeck - 0.06, -neckHalfX, yNeck - 0.14, -neckHalfX, yNeck);
  } else {
    s.lineTo(neckHalfX, yBack + ir);
    s.quadraticCurveTo(neckHalfX, yBack, neckHalfX - ir, yBack);
    s.lineTo(-neckHalfX + ir, yBack);
    s.quadraticCurveTo(-neckHalfX, yBack, -neckHalfX, yBack + ir);
  }
  s.lineTo(-neckHalfX, half - tr);
  s.quadraticCurveTo(-neckHalfX, half, -neckHalfX - tr, half);
  s.lineTo(-half + R, half);
  s.quadraticCurveTo(-half, half, -half, half - R);
  s.lineTo(-half, -half + R);
  s.quadraticCurveTo(-half, -half, -half + R, -half);
  return s;
}

/** Flat CCW shape for a single-open-edge water sheet (canonical North-open, rotated by caller). */
function northOpenWaterShape(openEdgeZ: number, neckHalfX: number, basinHalfX: number, backZ: number, basin: boolean): THREE.Shape {
  const s = new THREE.Shape();
  const yOpen = -openEdgeZ; // +1.006 in shape y
  const yBack = -backZ;
  const ir = basin ? Math.min(0.42, basinHalfX * 0.65) : Math.min(0.16, neckHalfX * 0.35);
  const yNeck = 0.48;
  s.moveTo(-neckHalfX, yOpen);
  if (basin && basinHalfX > neckHalfX + 0.01) {
    s.lineTo(-neckHalfX, yNeck);
    s.bezierCurveTo(-neckHalfX, yNeck - 0.12, -basinHalfX, yNeck - 0.05, -basinHalfX, yNeck - 0.2);
    s.lineTo(-basinHalfX, yBack + ir);
    s.quadraticCurveTo(-basinHalfX, yBack, -basinHalfX + ir, yBack);
    s.lineTo(basinHalfX - ir, yBack);
    s.quadraticCurveTo(basinHalfX, yBack, basinHalfX, yBack + ir);
    s.lineTo(basinHalfX, yNeck - 0.2);
    s.bezierCurveTo(basinHalfX, yNeck - 0.05, neckHalfX, yNeck - 0.12, neckHalfX, yNeck);
  } else {
    s.lineTo(-neckHalfX, yBack + ir);
    s.quadraticCurveTo(-neckHalfX, yBack, -neckHalfX + ir, yBack);
    s.lineTo(neckHalfX - ir, yBack);
    s.quadraticCurveTo(neckHalfX, yBack, neckHalfX, yBack + ir);
  }
  s.lineTo(neckHalfX, yOpen);
  s.closePath();
  return s;
}

function openAngleFor(open: TileWaterLayout['open']): number {
  if (open.n) return 0;
  if (open.e) return -Math.PI / 2;
  if (open.s) return Math.PI;
  return Math.PI / 2;
}

/**
 * Four bank bands around a hole inside a tile cap (ADR 0078). An open side gets no band, so the water or lava reaches the
 * seam and the neighbour continues it. Bands narrower than 4 cm are skipped.
 */
function capBandGeos(
  half: number,
  hole: { x0: number; z0: number; x1: number; z1: number },
  open: { n: boolean; e: boolean; s: boolean; w: boolean },
  thickness: number,
  bevel: number,
  creaseDeg: number,
): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const bx0 = Math.max(-half, hole.x0), bz0 = Math.max(-half, hole.z0);
  const bx1 = Math.min(half, hole.x1), bz1 = Math.min(half, hole.z1);
  const band = (x0: number, z0: number, x1: number, z1: number) => {
    if (x1 - x0 > 0.04 && z1 - z0 > 0.04) out.push(softSlab(shapeRect(x0, z0, x1, z1, 0.04), thickness, bevel, creaseDeg));
  };
  if (!open.n) band(-half, -half, half, bz0);
  if (!open.s) band(-half, bz1, half, half);
  if (!open.w) band(-half, bz0, bx0, bz1);
  if (!open.e) band(bx1, bz0, half, bz1);
  return out;
}

function shelfSlabsForRect(
  outer: Rect2D,
  inner: Rect2D,
  thickness: number,
  creaseDeg: number,
  skip: { n?: boolean; e?: boolean; s?: boolean; w?: boolean } = {},
): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const addBand = (x0: number, z0: number, x1: number, z1: number) => {
    const w = x1 - x0, d = z1 - z0;
    if (w <= 0.02 || d <= 0.02) return;
    const r = Math.min(0.06, w * 0.4, d * 0.4);
    out.push(softSlab(shapeRect(x0, z0, x1, z1, r), thickness, Math.min(0.028, w * 0.2, d * 0.2), creaseDeg));
  };
  const ix0 = Math.max(outer.x0, inner.x0), ix1 = Math.min(outer.x1, inner.x1);
  const iz0 = Math.max(outer.z0, inner.z0), iz1 = Math.min(outer.z1, inner.z1);
  if (!skip.n) addBand(outer.x0, outer.z0, outer.x1, iz0);
  if (!skip.s) addBand(outer.x0, iz1, outer.x1, outer.z1);
  if (!skip.w) addBand(outer.x0, iz0, ix0, iz1);
  if (!skip.e) addBand(ix1, iz0, outer.x1, iz1);
  return out;
}

export function waterParams(content: Content, lib: MaterialLibrary, tileId?: string): WaterParams {
  const w = content.environment.vfx.water;
  // A habitat may carry its own atmosphere profile (H03 Autumn Hollow): season look and water/debris values live in
  // the scene file and override only this world's copy, leaving the shared environment content untouched.
  const atmo = content.scene.atmosphere;
  const floating = atmosphereFloating(content.environment.vfx.floating, atmo);
  const local = tileId ? content.scene.waterByHabitat?.[owningHabitat(content, tileId)] : undefined;
  const ow = local ?? atmo?.water;
  const frozen = ow?.frozen === true;
  return {
    shallow: lib.color(ow?.shallow ?? w.shallow),
    deep: lib.color(ow?.deep ?? w.deep),
    foam: lib.color(ow?.foam ?? w.foam),
    opacity: ow?.opacity ?? w.opacity,
    roughness: ow?.roughness ?? 0.18,
    envMapIntensity: ow?.envIntensity ?? 0.9,
    reflection: lib.color(ow?.reflectionColor ?? 'leaf_autumn_a'),
    reflectionStrength: ow?.reflectionStrength ?? 0,
    waveSpeed: ow?.waveSpeed ?? w.waveSpeed,
    waveScale: ow?.waveScale ?? w.waveScale,
    rippleStrength: ow?.rippleStrength ?? w.rippleStrength,
    // Opt-in procedural caustic light network (H04+). Omitted strength = 0, so older scenes render unchanged.
    radiance: ow?.radiance ?? 0,
    causticStrength: ow?.causticStrength ?? 0,
    causticScale: ow?.causticScale ?? CAUSTIC_DEFAULTS.scale,
    causticSpeed: ow?.causticSpeed ?? CAUSTIC_DEFAULTS.speed,
    causticTint: lib.color(ow?.causticTint ?? CAUSTIC_DEFAULTS.tint, CAUSTIC_DEFAULTS.fallbackTint),
    ...(ow?.drift ? { drift: { ...ow.drift } } : {}),
    layers: w,
    floating,
    leafColors: floating.leafColors.map((c) => lib.color(c)),
    petalColors: floating.petalColors.map((c) => lib.color(c)),
    // Opt-in frozen lake look (H05). Omitted/false keeps the ordinary liquid water program and params unchanged.
    frozen,
    ...(frozen ? {
      icePale: lib.color('frost_lake_pale', ICE_DEFAULTS.pale),
      iceDeep: lib.color('frost_lake_deep', ICE_DEFAULTS.deep),
      iceGlint: lib.color('frost_lake_glint', ICE_DEFAULTS.glint),
      iceCrack: lib.color('frost_lake_crack', ICE_DEFAULTS.crack),
    } : {}),
  };
}

export function buildTile(t: ResolvedTile, content: Content, lib: MaterialLibrary, world: { uniforms: MaterialLibrary['uniforms']; materials?: Record<string, string> }): TileView {
  const std = content.standards.tile;
  const pond = pondProfile(std);
  const geoStd = content.standards.geometry;
  const type = content.tiles.types[t.typeId];
  const recipe = (key: string) => terrainMaterialKey(content, t, key, world.materials);
  const capKey = recipe(type.cap), bodyKey = recipe(type.body), shelfKey = recipe('sand');
  const capFinish = lib.resolveDef(capKey).terrainFinish;
  const bodyFinish = lib.resolveDef(bodyKey).terrainFinish;
  const shelfFinish = lib.resolveDef(shelfKey).terrainFinish;
  const S = std.size - std.gap;
  const half = S / 2;
  const cs = cellSize(content.standards);
  const n = std.cellsPerSide;
  const group = new THREE.Group();
  group.name = `tile:${t.id}`;
  group.position.set(...t.origin);
  group.userData = { kind: 'tile', tileId: t.id };
  const pickables: THREE.Mesh[] = [];

  const wl = tileWaterLayout(t, std, type.waterShape ?? 'pond');
  const wr = waterRect(t.cells);
  const bankOuter = pond.bankOuter;
  let rect: { x0: number; z0: number; x1: number; z1: number } | null = null;
  if (wr) {
    rect = { x0: (wr.c0 - n / 2) * cs, z0: (wr.r0 - n / 2) * cs, x1: (wr.c1 + 1 - n / 2) * cs, z1: (wr.r1 + 1 - n / 2) * cs };
  }
  const grow = (g: number) => (rect ? { x0: rect.x0 - g, z0: rect.z0 - g, x1: rect.x1 + g, z1: rect.z1 + g } : null);
  // a closed lava pool is cut out of the cap like a pond (lava never counts as water)
  const lava = rect ? null : lavaRect(t.cells, n, cs);

  // ── cap
  const capThickness = std.capThickness + (wl ? pond.capExtra : 0);
  const capGeos: THREE.BufferGeometry[] = [];
  const lavaSides = lava ? lavaOpenSides(t.cells) : null;
  if (lava && lavaSides && (lavaSides.n || lavaSides.e || lavaSides.s || lavaSides.w)) {
    // lava joined to a neighbour (ADR 0078): bank bands around the pool; open sides stay bare so the lava reaches the seam
    capGeos.push(...capBandGeos(half, { x0: lava.x0 - bankOuter, z0: lava.z0 - bankOuter, x1: lava.x1 + bankOuter, z1: lava.z1 + bankOuter }, lavaSides, capThickness, std.capBevel, geoStd.creaseAngleDeg));
  } else if (!wl || !wl.isOpen) {
    const capShape = shapeRect(-half, -half, half, half, std.cornerRadius);
    const pit = rect ? grow(bankOuter)! : lava ? { x0: lava.x0 - bankOuter, z0: lava.z0 - bankOuter, x1: lava.x1 + bankOuter, z1: lava.z1 + bankOuter } : null;
    if (pit) capShape.holes.push(holeRect(pit.x0, pit.z0, pit.x1, pit.z1, Math.min(0.32, (pit.x1 - pit.x0) / 2)));
    capGeos.push(softSlab(capShape, capThickness, std.capBevel, geoStd.creaseAngleDeg));
  } else if ((wl.open.n && wl.open.s) || (wl.open.w && wl.open.e)) {
    // Through-stream (two opposite edges open): two clean rounded side-bank slabs.
    const c = wl.capRects[0];
    if (wl.open.n && wl.open.s) {
      const lw = c.x0 - (-half), rw = half - c.x1;
      if (lw > 0.08) capGeos.push(softSlab(shapeRect(-half, -half, c.x0, half, Math.min(std.cornerRadius, lw * 0.42)), capThickness, std.capBevel, geoStd.creaseAngleDeg));
      if (rw > 0.08) capGeos.push(softSlab(shapeRect(c.x1, -half, half, half, Math.min(std.cornerRadius, rw * 0.42)), capThickness, std.capBevel, geoStd.creaseAngleDeg));
    } else {
      const nh = c.z0 - (-half), sh = half - c.z1;
      if (nh > 0.08) capGeos.push(softSlab(shapeRect(-half, -half, half, c.z0, Math.min(std.cornerRadius, nh * 0.42)), capThickness, std.capBevel, geoStd.creaseAngleDeg));
      if (sh > 0.08) capGeos.push(softSlab(shapeRect(-half, c.z1, half, half, Math.min(std.cornerRadius, sh * 0.42)), capThickness, std.capBevel, geoStd.creaseAngleDeg));
    }
  } else if (Number(wl.open.n) + Number(wl.open.e) + Number(wl.open.s) + Number(wl.open.w) >= 2 && rect) {
    // Corner of a connected lake (two adjacent open sides, ADR 0078): four bank bands around the water hole. Open sides
    // get no cap, so the water reaches the seam and the neighbour continues it.
    capGeos.push(...capBandGeos(half, grow(bankOuter)!, wl.open, capThickness, std.capBevel, geoStd.creaseAngleDeg));
  } else {
    // Single open edge (spring_source or pond_inlet): canonical North-open rounded U/crescent slab rotated to match.
    const isBasin = wl.shape === 'basin' && wl.capRects.length > 1;
    const neck = isBasin ? wl.capRects[1] : wl.capRects[0];
    const basin = wl.capRects[0];
    const vertical = wl.open.n || wl.open.s;
    const neckHalf = vertical ? (neck.x1 - neck.x0) / 2 : (neck.z1 - neck.z0) / 2;
    const basinHalf = vertical ? (basin.x1 - basin.x0) / 2 : (basin.z1 - basin.z0) / 2;
    const backZ = wl.open.n ? basin.z1 : wl.open.s ? -basin.z0 : wl.open.e ? -basin.x0 : basin.x1;
    const uShape = northOpenCapShape(half, std.cornerRadius, neckHalf, basinHalf, backZ, isBasin);
    const uGeo = softSlab(uShape, capThickness, std.capBevel, geoStd.creaseAngleDeg);
    const ang = openAngleFor(wl.open);
    if (ang) uGeo.rotateY(ang);
    capGeos.push(uGeo);
  }
  for (const g of capGeos) {
    ensureColor(g);
    bakeAO(g, 0.12, geoStd.vertexAO.downFacing);
    tintTerrainVertices(g, t, capFinish);
    setSway(g, 0);
  }
  const cap = new THREE.Mesh(mergeAll(capGeos), lib.get(capKey));
  cap.castShadow = true;
  cap.receiveShadow = true;
  cap.name = 'cap';
  group.add(cap);
  pickables.push(cap);

  // closed lava pool: a dark basalt bed under an animated lava surface at the water level
  let lavaView: LavaSurface | undefined;
  if (lava) {
    // the bed grows past closed borders only; an open border meets the neighbour's bed at the seam exactly
    const lo = lavaSides ?? { n: false, e: false, s: false, w: false };
    const bedGeo = softSlab(
      shapeRect(lo.w ? lava.x0 : lava.x0 - 0.04, lo.n ? lava.z0 : lava.z0 - 0.04, lo.e ? lava.x1 : lava.x1 + 0.04, lo.s ? lava.z1 : lava.z1 + 0.04, 0.12),
      pond.bedThickness, 0.015, geoStd.creaseAngleDeg,
    );
    bedGeo.translate(0, pond.bedTop, 0);
    ensureColor(bedGeo);
    const bedCol = bedGeo.attributes.color as THREE.BufferAttribute;
    const [bedR, bedG, bedB] = hexToUnit(content.palette.colors.lava_bed.hex);
    for (let i = 0; i < bedCol.count; i++) bedCol.setXYZ(i, bedR, bedG, bedB);
    const bed = new THREE.Mesh(bedGeo, lib.get('soil'));
    bed.receiveShadow = true;
    bed.name = 'lava-bed';
    group.add(bed);
    lavaView = buildLavaSurface(lava, -std.waterDepth, lavaColors(content.palette.colors));
    group.add(lavaView.mesh);
  }

  // ── body: soil block down to the shared base plane (recessed beneath open-edge water channels)
  const bodyBottom = -std.baseDepth - t.origin[1];
  const bodyW = S - std.bodyInset * 2;
  const bodyGeos: THREE.BufferGeometry[] = [];
  if (!wl || !wl.isOpen) {
    const bodyTop = -capThickness * 0.55;
    const bodyH = bodyTop - bodyBottom;
    const bodyGeo = roundedBoxGeo(bodyW, bodyH, bodyW, std.bodyRadius, 3);
    bodyGeo.translate(0, bodyBottom + bodyH / 2, 0);
    bodyGeos.push(bodyGeo);
  } else {
    const bedTop = pond.bedTop - pond.bedThickness + 0.015;
    const lowerH = Math.max(0.08, bedTop - bodyBottom);
    const lowerGeo = roundedBoxGeo(bodyW, lowerH, bodyW, Math.min(std.bodyRadius, lowerH * 0.4), 3);
    lowerGeo.translate(0, bodyBottom + lowerH / 2, 0);
    bodyGeos.push(lowerGeo);
  }
  for (const g of bodyGeos) {
    ensureColor(g);
    bakeAO(g, content.standards.geometry.vertexAO.ground * 0.9, 0.2);
    tintTerrainVertices(g, t, bodyFinish);
  }
  const body = new THREE.Mesh(mergeAll(bodyGeos), lib.get(bodyKey));
  body.castShadow = true;
  body.receiveShadow = true;
  body.name = 'body';
  group.add(body);
  pickables.push(body);

  // ── pond / stream / basin pieces
  let water: WaterSurface | undefined;
  if (wl && !wl.isOpen && rect) {
    const shelfOuter = grow(pond.shelfOuter)!;
    const shelfInner = grow(pond.shelfInner)!;
    const shelfShape = shapeRect(shelfOuter.x0, shelfOuter.z0, shelfOuter.x1, shelfOuter.z1, 0.34);
    shelfShape.holes.push(holeRect(shelfInner.x0, shelfInner.z0, shelfInner.x1, shelfInner.z1, Math.min(0.26, (shelfInner.x1 - shelfInner.x0) / 2)));
    const shelfGeo = softSlab(shelfShape, pond.shelfThickness, 0.035, geoStd.creaseAngleDeg);
    shelfGeo.translate(0, pond.shelfTop, 0);
    ensureColor(shelfGeo);
    bakeAO(shelfGeo, 0.25, 0.3);
    tintTerrainVertices(shelfGeo, t, shelfFinish);
    const shelf = new THREE.Mesh(mergeAll([shelfGeo]), lib.get(shelfKey));
    shelf.receiveShadow = true;
    shelf.castShadow = true;
    shelf.name = 'shelf';
    group.add(shelf);

    const bedOuter = grow(bankOuter)!;
    const bedGeo = softSlab(shapeRect(bedOuter.x0, bedOuter.z0, bedOuter.x1, bedOuter.z1, 0.3), pond.bedThickness, 0.02, geoStd.creaseAngleDeg);
    bedGeo.translate(0, pond.bedTop, 0);
    ensureColor(bedGeo);
    const bedCol = bedGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < bedCol.count; i++) bedCol.setXYZ(i, 0.62, 0.62, 0.62);
    const bed = new THREE.Mesh(mergeAll([bedGeo]), lib.get(shelfKey));
    bed.receiveShadow = true;
    bed.name = 'bed';
    group.add(bed);

    // water surface: tucks just under the sandy lip
    const wOuter = grow(pond.waterOuter)!;
    const wShape = shapeRect(wOuter.x0, wOuter.z0, wOuter.x1, wOuter.z1, 0.3);
    const wGeo = new THREE.ShapeGeometry(wShape, 12);
    wGeo.rotateX(-Math.PI / 2);
    wGeo.deleteAttribute('uv');
    wGeo.translate(0, -std.waterDepth, 0);
    const inner = shelfInner;
    water = new WaterSurface(
      wGeo,
      {
        cx: t.origin[0] + (inner.x0 + inner.x1) / 2,
        cz: t.origin[2] + (inner.z0 + inner.z1) / 2,
        hx: (inner.x1 - inner.x0) / 2,
        hz: (inner.z1 - inner.z0) / 2,
        radius: Math.min(0.26, (inner.x1 - inner.x0) / 2),
        y: t.origin[1] - std.waterDepth,
      },
      waterParams(content, lib, t.id),
      world.uniforms,
    );
    group.add(water.mesh);
  } else if (wl && wl.isOpen) {
    // Open-edge stream / spring / crescent pond-inlet (skip open edges AND internal neck↔basin junction so water is 100% seamless)
    const shelfGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < wl.shelfOuterRects.length; i++) {
      const skip =
        wl.shape === 'basin' && i === 1
          ? { n: wl.open.n || wl.open.s, s: wl.open.n || wl.open.s, w: wl.open.w || wl.open.e, e: wl.open.w || wl.open.e }
          : wl.open;
      shelfGeos.push(...shelfSlabsForRect(wl.shelfOuterRects[i], wl.waterRects[i], pond.shelfThickness, geoStd.creaseAngleDeg, skip));
    }
    if (shelfGeos.length) {
      const shelfGeo = mergeAll(shelfGeos);
      shelfGeo.translate(0, pond.shelfTop, 0);
      ensureColor(shelfGeo);
      bakeAO(shelfGeo, 0.25, 0.3);
      tintTerrainVertices(shelfGeo, t, shelfFinish);
      const shelf = new THREE.Mesh(shelfGeo, lib.get(shelfKey));
      shelf.receiveShadow = true;
      shelf.castShadow = true;
      shelf.name = 'shelf';
      group.add(shelf);
    }

    // Recessed sandy bed extending flush across open edges so adjacent streams have zero bottom crack.
    const bedGeos = wl.meshRects.map((m) => {
      const bw = m.x1 - m.x0, bd = m.z1 - m.z0;
      const bg = softSlab(shapeRect(m.x0 - 0.04, m.z0 - 0.04, m.x1 + 0.04, m.z1 + 0.04, Math.min(0.18, bw * 0.3, bd * 0.3)), pond.bedThickness, 0.015, geoStd.creaseAngleDeg);
      bg.translate(0, pond.bedTop, 0);
      return bg;
    });
    const bedGeo = mergeAll(bedGeos);
    ensureColor(bedGeo);
    const bedCol = bedGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < bedCol.count; i++) bedCol.setXYZ(i, 0.62, 0.68, 0.72);
    const bed = new THREE.Mesh(bedGeo, lib.get(shelfKey));
    bed.receiveShadow = true;
    bed.name = 'bed';
    group.add(bed);

    // Continuous water plane
    let wGeo: THREE.BufferGeometry;
    // A straight channel, or a corner of a connected lake (two adjacent open sides, ADR 0078): the rectangle already
    // reaches every open border, so it is the water plane. Only a single open side uses the inlet outline below.
    const openCount = Number(wl.open.n) + Number(wl.open.e) + Number(wl.open.s) + Number(wl.open.w);
    if ((wl.open.n && wl.open.s) || (wl.open.w && wl.open.e) || openCount >= 2) {
      const m = wl.meshRects[0];
      wGeo = new THREE.ShapeGeometry(shapeRect(m.x0, m.z0, m.x1, m.z1, 0.02), 8);
      wGeo.rotateX(-Math.PI / 2);
    } else {
      const isBasin = wl.shape === 'basin' && wl.meshRects.length > 1;
      const neck = isBasin ? wl.meshRects[1] : wl.meshRects[0];
      const basin = wl.meshRects[0];
      const vertical = wl.open.n || wl.open.s;
      const neckHalf = vertical ? (neck.x1 - neck.x0) / 2 : (neck.z1 - neck.z0) / 2;
      const basinHalf = vertical ? (basin.x1 - basin.x0) / 2 : (basin.z1 - basin.z0) / 2;
      const backZ = wl.open.n ? basin.z1 : wl.open.s ? -basin.z0 : wl.open.e ? -basin.x0 : basin.x1;
      const openZ = -(std.size / 2 + 0.008);
      const ws = northOpenWaterShape(openZ, neckHalf, basinHalf, backZ, isBasin);
      wGeo = new THREE.ShapeGeometry(ws, 14);
      wGeo.rotateX(-Math.PI / 2);
      const ang = openAngleFor(wl.open);
      if (ang) wGeo.rotateY(ang);
    }
    wGeo.deleteAttribute('uv');
    wGeo.translate(0, -std.waterDepth, 0);
    const pw = wl.primaryWater;
    const flowLocal = type.waterFlow ?? [0, 0];
    const flowWorld = rotateLocal(flowLocal[0], flowLocal[1], t.placement.rot);
    const wp = waterParams(content, lib, t.id);
    wp.flow = flowWorld;
    wp.openEdges = [wl.open.n ? 1 : 0, wl.open.e ? 1 : 0, wl.open.s ? 1 : 0, wl.open.w ? 1 : 0];
    wp.extraRects = wl.waterRects.slice(1).map((r) => ({
      x0: t.origin[0] + r.x0, z0: t.origin[2] + r.z0, x1: t.origin[0] + r.x1, z1: t.origin[2] + r.z1,
    }));
    water = new WaterSurface(
      wGeo,
      {
        cx: t.origin[0] + (pw.x0 + pw.x1) / 2,
        cz: t.origin[2] + (pw.z0 + pw.z1) / 2,
        hx: (pw.x1 - pw.x0) / 2,
        hz: (pw.z1 - pw.z0) / 2,
        radius: wl.sdfRadius,
        y: t.origin[1] - std.waterDepth,
      },
      wp,
      world.uniforms,
    );
    group.add(water.mesh);
  }

  // ── stepping stones on path cells
  const path = content.tiles.path;
  const rng = new Rng(hashString(`${content.scene.seed}:${t.id}:path`));
  const stones: Record<string, THREE.BufferGeometry[]> = {};
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (t.cells[r][c] !== 'p') continue;
      const [lx, lz] = cellCenterLocal(c, r, content.standards);
      for (let k = 0; k < path.stonesPerCell; k++) {
        const rad = rng.range(path.radius[0], path.radius[1]);
        const g = discGeo(rad, path.height, 18);
        ensureColor(g);
        bakeAO(g, 0.25, 0.3);
        g.scale(1, 1, rng.range(0.78, 0.92));
        g.rotateY(rng.range(0, Math.PI));
        // keep stones inside the cap
        const px = THREE.MathUtils.clamp(lx + rng.range(-1, 1) * path.jitter, -half + rad + 0.04, half - rad - 0.04);
        const pz = THREE.MathUtils.clamp(lz + rng.range(-1, 1) * path.jitter, -half + rad + 0.04, half - rad - 0.04);
        g.translate(px, -path.height * 0.45, pz);
        const m = recipe(rng.pick(path.materials));
        (stones[m] ??= []).push(g);
      }
    }
  }
  for (const [m, geos] of Object.entries(stones)) {
    const mesh = new THREE.Mesh(mergeAll(geos), lib.get(m));
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = 'path';
    group.add(mesh);
  }
  return { id: t.id, group, pickables, water, lava: lavaView };
}

/**
 * Closes the see-through slit between neighbouring tile bodies. The soil blocks are inset from the caps, so a
 * camera that looks along a seam (the front and side presets, or a low orbit) sees the sky between them. One dark
 * joint per pair of neighbouring tiles, merged into a single mesh for the whole board: the seam stays a crisp
 * shadowed crevice at the top and can no longer be seen through. Returns null when no two tiles touch.
 */
export function buildSeams(tiles: ResolvedTile[], content: Content, lib: MaterialLibrary): THREE.Mesh | null {
  const std = content.standards.tile;
  const S = std.size - std.gap;
  const bodyW = S - std.bodyInset * 2;
  const slit = std.size - bodyW; // clear distance between two neighbouring bodies
  const byCoord = new Map(tiles.map((t) => [`${t.placement.x},${t.placement.z}`, t] as const));
  const pond = pondProfile(std);
  const bodyTop = (t: ResolvedTile) => {
    const oe = waterOpenEdges(t.cells);
    const lo = lavaOpenSides(t.cells);
    if (oe.n || oe.e || oe.s || oe.w || lo.n || lo.e || lo.s || lo.w) return t.origin[1] + pond.bedTop - pond.bedThickness;
    return t.origin[1] - (std.capThickness + (waterRect(t.cells) ? 0.12 : 0)) * 0.55;
  };
  const bottom = -std.baseDepth;
  const length = Math.max(0.1, bodyW - std.bodyRadius * 2);
  const geos: THREE.BufferGeometry[] = [];
  for (const a of tiles) {
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const b = byCoord.get(`${a.placement.x + dx},${a.placement.z + dz}`);
      if (!b) continue;
      const top = Math.min(bodyTop(a), bodyTop(b)) - 0.01;
      const h = top - bottom;
      if (h <= 0.02) continue;
      const g = new THREE.BoxGeometry(dx ? slit + 0.05 : length, h, dz ? slit + 0.05 : length);
      g.deleteAttribute('uv');
      ensureColor(g, 0.42); // deep in the crevice: dark, never lit
      setSway(g, 0);
      g.translate((a.origin[0] + b.origin[0]) / 2, bottom + h / 2, (a.origin[2] + b.origin[2]) / 2);
      geos.push(g);
    }
  }
  if (!geos.length) return null;
  const mesh = new THREE.Mesh(mergeAll(geos), lib.get('soil'));
  mesh.name = 'seams';
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return mesh;
}

export function disposeTile(v: TileView): void {
  v.lava?.dispose();
  v.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o !== v.water?.mesh) (o as THREE.Mesh).geometry.dispose();
  });
  v.water?.dispose();
}
