/**
 * Geometry kernel: soft, rounded, parametric primitives (Bible 03).
 * Every primitive returns an INDEXED BufferGeometry with exactly: position, normal, color (vertex AO), sway (vec2).
 * No UVs, no textures: surface variation comes from vertex colour AO + lighting.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise3, Rng, smoothstep } from '../core/rng.ts';
import type { PartDefT } from '../core/schema.ts';

export interface GeoStandards {
  sphereSegments: [number, number];
  latheSegments: number;
  ground: number;
  downFacing: number;
  /** Size-aware segment counts (standards.geometry.tessellation); absent or disabled = every part gets the full counts */
  tessellation?: { enabled: boolean; fullAt: number; floor: number };
}

/**
 * Share of the standard segment counts a part keeps, from its size. sqrt because the visible curvature error of a
 * polygonal circle falls with the square of the segment count, so the count that hides it grows with the square root of
 * the radius: a part half the size needs ~70 % of the segments, a quarter of the size 50 %.
 */
export function tessellationScale(extent: number, t: GeoStandards['tessellation']): number {
  if (!t?.enabled || !(extent > 0)) return 1;
  return Math.min(1, Math.max(t.floor, Math.sqrt(extent / t.fullAt)));
}

/** The largest half-extent of a part (u): sphere radii, lathe radii and half height, leaf half length. */
export function partExtent(part: Pick<PartDefT, 'shape' | 'size'>): number {
  const s = part.size;
  switch (part.shape) {
    case 'sphere':
    case 'roundedBox': return Math.max(s[0], s[1] ?? s[0], s[2] ?? s[0]);
    case 'cylinder': return Math.max(s[0], s[2] ?? s[0], s[1] / 2);
    case 'cone':
    case 'dome': return Math.max(s[0], s[1] / 2);
    case 'leaf': return Math.max(s[0], (s[2] ?? s[0] * 1.6) / 2);
    default: return Math.max(...s);
  }
}

const DEG = Math.PI / 180;
const v2 = (x: number, y: number) => new THREE.Vector2(Math.max(0, x), y);

function weldSmooth(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const w = mergeVertices(g, 1e-5);
  w.computeVertexNormals();
  return w;
}

function lathe(points: THREE.Vector2[], segments: number): THREE.BufferGeometry {
  return weldSmooth(new THREE.LatheGeometry(points, segments));
}

function arc(out: THREE.Vector2[], cx: number, cy: number, r: number, a0: number, a1: number, steps: number) {
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push(v2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
}

/** Ellipsoid with optional pear taper, flattened bottom and soft lumps. Centred on the origin. */
export function sphereGeo(rx: number, ry: number, rz: number, p: Record<string, number> = {}, seg: [number, number] = [28, 18]): THREE.BufferGeometry {
  const ws = Math.round(seg[0] * (p.seg ?? 1)), hs = Math.round(seg[1] * (p.seg ?? 1));
  const g = weldSmooth(new THREE.SphereGeometry(1, Math.max(8, ws), Math.max(6, hs)));
  const pos = g.attributes.position as THREE.BufferAttribute;
  const flat = p.flat ?? 0, pear = p.pear ?? 0, lumps = p.lumps ?? 0, seed = p.seed ?? 0;
  const cut = -1 + flat;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (lumps) {
      const d = 1 + lumps * noise3(x * 1.9 + seed, y * 1.9, z * 1.9, seed);
      x *= d; y *= d; z *= d;
    }
    if (pear) {
      const s = 1 + pear * -y * 0.5;
      x *= s; z *= s;
    }
    if (flat > 0 && y < cut) y = cut + (y - cut) * 0.18;
    pos.setXYZ(i, x * rx, y * ry, z * rz);
  }
  g.computeVertexNormals();
  return g;
}

export function roundedBoxGeo(w: number, h: number, d: number, radius?: number, seg = 3): THREE.BufferGeometry {
  const r = Math.min(radius ?? Math.min(w, h, d) * 0.18, Math.min(w, h, d) * 0.49);
  const g = new RoundedBoxGeometry(w, h, d, seg, r);
  g.deleteAttribute('uv');
  return g.index ? g : mergeVertices(g, 1e-6);
}

/** Lathe cylinder from y=0 to y=h with rounded rims and optional root flare. */
export function cylinderGeo(rB: number, h: number, rT: number, p: Record<string, number> = {}, segments = 24): THREE.BufferGeometry {
  const bevel = Math.min(p.bevel ?? Math.min(rB, rT, h) * 0.25, rT * 0.95, rB * 0.95, h * 0.45);
  const flare = p.flare ?? 0;
  const pts: THREE.Vector2[] = [v2(0, 0)];
  const rb = rB + flare;
  const bb = bevel * 0.6;
  arc(pts, rb - bb, bb, bb, -Math.PI / 2, 0, 3);
  if (flare > 0) {
    // ease from the flared root back to the trunk radius over the lower quarter
    for (let i = 1; i <= 4; i++) {
      const t = i / 4;
      const y = bb + (h * 0.28 - bb) * t;
      const r = rB + flare * (1 - t) * (1 - t);
      pts.push(v2(r, y));
    }
  }
  const yTop = h - bevel;
  // taper from base radius to top radius
  pts.push(v2(rB + (rT - rB) * 0.5, h * 0.5));
  arc(pts, rT - bevel, yTop, bevel, 0, Math.PI / 2, 5);
  pts.push(v2(0, h));
  const g = lathe(pts, segments);
  const bend = p.bend ?? 0;
  if (bend) {
    // sweep the cylinder sideways (+X for positive bend), curving more toward the top
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const s = Math.max(0, pos.getY(i)) / h;
      pos.setX(i, pos.getX(i) + bend * s * s);
    }
    g.computeVertexNormals();
  }
  return g;
}

/** Rounded cone from y=0 to y=h with a bulging rim and a soft tip. */
export function coneGeo(r: number, h: number, p: Record<string, number> = {}, segments = 24): THREE.BufferGeometry {
  const bevel = Math.min(p.bevel ?? r * 0.15, r * 0.5, h * 0.3);
  const tip = Math.min(p.tip ?? r * 0.18, r * 0.8, h * 0.4);
  const pts: THREE.Vector2[] = [v2(0, bevel * 0.2), v2(r - bevel, 0)];
  const slope = Math.atan2(h, r);
  arc(pts, r - bevel, bevel, bevel, -Math.PI / 2, Math.PI / 2 - slope, 5);
  // straight flank up to the tip sphere
  const tipCy = h - tip / Math.cos(slope) * 0.85;
  const flankEndR = tip * Math.cos(Math.PI / 2 - slope);
  const startR = pts[pts.length - 1].x, startY = pts[pts.length - 1].y;
  const endY = tipCy + tip * Math.sin(Math.PI / 2 - slope);
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    pts.push(v2(startR + (flankEndR - startR) * t, startY + (endY - startY) * t));
  }
  arc(pts, 0, tipCy, tip, Math.PI / 2 - slope, Math.PI / 2, 4);
  return lathe(pts, segments);
}

/** Mushroom-cap dome: concave underside, rounded lip, elliptical top. y from 0 (underside rim) to h. */
export function domeGeo(r: number, h: number, p: Record<string, number> = {}, segments = 24): THREE.BufferGeometry {
  const lip = Math.min(p.lip ?? h * 0.25, h * 0.5);
  const pts: THREE.Vector2[] = [v2(0, lip * 0.9), v2(r * 0.55, lip * 0.35), v2(r * 0.86, lip * 0.05)];
  arc(pts, r - lip * 0.5, lip * 0.5, lip * 0.5, -Math.PI / 2, 0, 3);
  for (let i = 1; i <= 9; i++) {
    const t = (i / 9) * (Math.PI / 2);
    pts.push(v2(r * Math.cos(t), lip * 0.5 + (h - lip * 0.5) * Math.sin(t)));
  }
  pts[pts.length - 1] = v2(0, h);
  return lathe(pts, segments);
}

/** Pebble / end-cap disc with a fully rounded edge, y from 0 to h. */
export function discGeo(r: number, h: number, segments = 24): THREE.BufferGeometry {
  const e = h / 2;
  const pts: THREE.Vector2[] = [v2(0, 0), v2(r - e, 0)];
  arc(pts, r - e, e, e, -Math.PI / 2, Math.PI / 2, 6);
  pts.push(v2(0, h));
  return lathe(pts, segments);
}

/** Lily pad: thin disc with a wedge notch. */
export function padDiscGeo(r: number, h: number, notchDeg = 30): THREE.BufferGeometry {
  const n = notchDeg * DEG;
  const g = new THREE.CylinderGeometry(r, r * 0.96, h, 28, 1, false, n / 2, Math.PI * 2 - n);
  g.deleteAttribute('uv');
  g.translate(0, h / 2, 0);
  return g;
}

export function capsuleGeo(r: number, length: number): THREE.BufferGeometry {
  const g = new THREE.CapsuleGeometry(r, length, 5, 12);
  return weldSmooth(g);
}

export function torusGeo(R: number, tube: number, arcDeg = 360): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(R, tube, 8, 28, arcDeg * DEG);
  return weldSmooth(g);
}

/**
 * Leaf/petal blade lying in XZ, centred, pointing +Z. `params.lobes` (≥1) makes a flat maple blade: three
 * pointed lobes with deep sinuses. `params.petal` (≥1) makes a sakura petal: rounded with a notched tip.
 */
export function leafGeo(w: number, t: number, len: number, seg: [number, number] = [12, 8], params: Record<string, number> = {}): THREE.BufferGeometry {
  const g = weldSmooth(new THREE.SphereGeometry(1, seg[0], seg[1]));
  const pos = g.attributes.position as THREE.BufferAttribute;
  const lobes = params.lobes ?? 0, petal = params.petal ?? 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (lobes) {
      // maple blade: width swells at three lobe centres, sinks between them, tapers to the stalk
      const a = (z + 1) * 0.5;
      let bumps = 0;
      for (const c of [0.18, 0.52, 0.88]) bumps += Math.exp(-(((a - c) / 0.1) ** 2));
      const base = Math.min(1, (a + 0.06) / 0.2);
      const wm = (0.3 + 1.1 * Math.min(bumps, 1)) * base;
      pos.setXYZ(i, x * w * wm, y * t * 0.7 + x * x * t * 0.3, z * len * 0.5);
    } else if (petal) {
      // sakura petal: round outline, widest past the middle, cleft carved back into the tip
      const a = (z + 1) * 0.5;
      const roundness = Math.sin(Math.PI * a ** 0.85);
      const cleft = Math.exp(-(((a - 1) / 0.17) ** 2)) * Math.exp(-((Math.abs(x) / 0.4) ** 2));
      pos.setXYZ(i, x * w * (0.28 + 0.85 * roundness), y * t * 0.8 + x * x * t * 0.3, (z * 0.5 - cleft * 0.22) * len);
    } else {
      const taper = z > 0 ? 1 - 0.75 * z * z : 1 - 0.25 * z * z;
      const bend = (x * x) * 0.6; // slight cup
      pos.setXYZ(i, x * w * taper, y * t + bend * t * 2, z * len * 0.5);
    }
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A living leaf blade (Technique Library: rounded-geometry): base at the origin, tip along +Z, +Y is its thickness axis.
 * A lens cross-section that thins toward the edges, a rounded base and a pointed tip, a midrib fold (V) and a bend along
 * its length. One shared, welded ring grid, so the normals are smooth everywhere and there is no seam.
 */
export function bladeGeo(length: number, width: number, thickness: number, fold = 0.3, bend = 0.25, seg: [number, number] = [14, 12]): THREE.BufferGeometry {
  const [ns, nr] = seg;
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i <= ns; i++) {
    const s = i / ns;
    const prof = Math.sin(Math.PI * Math.pow(s, 0.72));
    const w = (width / 2) * Math.pow(Math.max(0, prof), 0.6);
    const h = (thickness / 2) * Math.pow(Math.max(0, prof), 0.6);
    const lift = bend * length * s * s;
    const shade = 0.8 + 0.2 * s; // restrained gradient: darker where it leaves the stem, lighter at the tip
    for (let j = 0; j < nr; j++) {
      const a = (j / nr) * Math.PI * 2;
      const x = w * Math.cos(a);
      pos.push(x, h * Math.sin(a) + fold * Math.abs(x) * 0.6 + lift, s * length);
      col.push(shade, shade, shade);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < ns; i++)
    for (let j = 0; j < nr; j++) {
      const a = i * nr + j, b = i * nr + ((j + 1) % nr), c = (i + 1) * nr + j, d = (i + 1) * nr + ((j + 1) % nr);
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Build one primitive from a PartDef's shape/size/params, in part-local space. */
export function shapeGeo(part: Pick<PartDefT, 'shape' | 'size' | 'params'>, std: GeoStandards): THREE.BufferGeometry {
  const s = part.size;
  const p = part.params ?? {};
  const k = tessellationScale(partExtent(part), std.tessellation);
  const sphereSeg: [number, number] = k >= 1 ? std.sphereSegments : [Math.round(std.sphereSegments[0] * k), Math.round(std.sphereSegments[1] * k)];
  const lathe = k >= 1 ? std.latheSegments : Math.max(8, Math.round(std.latheSegments * k));
  switch (part.shape) {
    case 'sphere': return sphereGeo(s[0], s[1] ?? s[0], s[2] ?? s[0], p, sphereSeg);
    case 'roundedBox': return roundedBoxGeo(s[0], s[1] ?? s[0], s[2] ?? s[0], p.radius, p.seg ?? 3);
    case 'cylinder': return cylinderGeo(s[0], s[1], s[2] ?? s[0], p, lathe);
    case 'cone': return coneGeo(s[0], s[1], p, lathe);
    case 'dome': return domeGeo(s[0], s[1], p, lathe);
    case 'capsule': return capsuleGeo(s[0], s[1]);
    case 'torus': return torusGeo(s[0], s[1], p.arc ?? 360);
    case 'leaf': return leafGeo(s[0], s[1], s[2] ?? s[0] * 1.6, undefined, p);
    case 'disc': return discGeo(s[0], s[1], lathe);
    case 'padDisc': return padDiscGeo(s[0], s[1], p.notch ?? 30);
  }
}

/** Multiply vertex colours by an AO term: darker toward the bottom of the part and on down-facing normals. */
export function bakeAO(g: THREE.BufferGeometry, strength: number, downFacing: number): void {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  ensureColor(g);
  const col = g.attributes.color as THREE.BufferAttribute;
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const span = Math.max(1e-4, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - bb.min.y) / span;
    let ao = 1 - strength * (1 - smoothstep(0, 0.65, t));
    ao *= 1 - downFacing * Math.max(0, -nor.getY(i)) * strength * 1.4;
    col.setXYZ(i, col.getX(i) * ao, col.getY(i) * ao, col.getZ(i) * ao);
  }
  col.needsUpdate = true;
}

/** After placement: darken vertices close to the object's ground plane (contact occlusion). */
export function bakeContactAO(g: THREE.BufferGeometry, groundY: number, strength: number, height = 0.14): void {
  const pos = g.attributes.position as THREE.BufferAttribute;
  ensureColor(g);
  const col = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const k = 1 - strength * (1 - smoothstep(0, height, pos.getY(i) - groundY));
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
}

export function ensureColor(g: THREE.BufferGeometry, value = 1): void {
  if (g.attributes.color) return;
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(value), 3));
}

/** Per-vertex wind weight: x = sway weight (already scaled by amplitude), y = speed multiplier. */
export function setSway(g: THREE.BufferGeometry, weight: number, speed = 1): void {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { a[i * 2] = weight; a[i * 2 + 1] = speed; }
  g.setAttribute('sway', new THREE.BufferAttribute(a, 2));
}

export function normalizeAttributes(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'sway'].includes(k)) g.deleteAttribute(k);
  ensureColor(g);
  if (!g.attributes.sway) setSway(g, 0, 1);
  if (!g.index) g = mergeVertices(g, 1e-6);
  return g;
}

export function partMatrix(part: Pick<PartDefT, 'pos' | 'rot' | 'scale'>): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler((part.rot?.[0] ?? 0) * DEG, (part.rot?.[1] ?? 0) * DEG, (part.rot?.[2] ?? 0) * DEG, 'XYZ'),
  );
  const sc = part.scale;
  const s = typeof sc === 'number' ? new THREE.Vector3(sc, sc, sc) : sc ? new THREE.Vector3(...sc) : new THREE.Vector3(1, 1, 1);
  m.compose(new THREE.Vector3(...(part.pos ?? [0, 0, 0])), q, s);
  return m;
}

/**
 * Build all geometry instances for a part (expanding `ring` replication), in object space.
 * Returns an array because rings produce several copies (merged later by material).
 */
export function buildPart(part: PartDefT, std: GeoStandards, swayAmount: number, swaySpeed: number): THREE.BufferGeometry[] {
  const base = shapeGeo(part, std);
  ensureColor(base);
  const ao = part.ao ?? 0.3;
  if (ao > 0) bakeAO(base, ao, std.downFacing);
  setSway(base, (part.sway ?? 0) * swayAmount, swaySpeed * (0.85 + ((part.sway ?? 0) % 0.3)));
  const M = partMatrix(part);
  const out: THREE.BufferGeometry[] = [];
  if (part.ring) {
    const rng = new Rng(part.ring.seed ?? 1);
    for (let k = 0; k < part.ring.count; k++) {
      const a = ((part.ring.phase ?? 0) * DEG) + (k / part.ring.count) * Math.PI * 2 + (part.ring.jitter ? rng.range(-1, 1) * part.ring.jitter * 2 : 0);
      const rad = part.ring.radius + (part.ring.jitter ? rng.range(-1, 1) * part.ring.jitter : 0);
      const y = part.ring.yJitter ? rng.range(-1, 1) * part.ring.yJitter : 0;
      const sj = 1 + (part.ring.scaleJitter ? rng.range(-1, 1) * part.ring.scaleJitter : 0);
      const local = new THREE.Matrix4()
        .makeTranslation(Math.cos(a) * rad, y, Math.sin(a) * rad)
        .multiply(new THREE.Matrix4().makeRotationY(-a))
        .multiply(new THREE.Matrix4().makeRotationZ((part.ring.tilt ?? 0) * DEG))
        .multiply(new THREE.Matrix4().makeScale(sj, sj, sj));
      const g = base.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, local));
      out.push(g);
    }
    base.dispose();
  } else {
    base.applyMatrix4(M);
    out.push(base);
  }
  return out;
}

export function mergeAll(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map(normalizeAttributes);
  if (norm.length === 1) return norm[0];
  const merged = mergeGeometries(norm, false);
  norm.forEach((g) => g.dispose());
  if (!merged) throw new Error('mergeGeometries failed (attribute mismatch)');
  return merged;
}

// ───────────────────────────────────────────────────── tile slab helpers

export function roundedRectPath(path: THREE.Path, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  path.moveTo(x + rr, y);
  path.lineTo(x + w - rr, y);
  path.quadraticCurveTo(x + w, y, x + w, y + rr);
  path.lineTo(x + w, y + h - rr);
  path.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  path.lineTo(x + rr, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - rr);
  path.lineTo(x, y + rr);
  path.quadraticCurveTo(x, y, x + rr, y);
}

/** Rounded-rect hole path wound clockwise (holes must wind opposite to the outer shape). */
export function roundedRectHole(x: number, y: number, w: number, h: number, r: number): THREE.Path {
  const p = new THREE.Path();
  const rr = Math.min(r, w / 2, h / 2);
  const steps = 8;
  const pts: THREE.Vector2[] = [];
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (i / steps) * (Math.PI / 2);
      pts.push(new THREE.Vector2(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr));
    }
  };
  corner(x + w - rr, y + rr, -Math.PI / 2);
  corner(x + w - rr, y + h - rr, 0);
  corner(x + rr, y + h - rr, Math.PI / 2);
  corner(x + rr, y + rr, Math.PI);
  pts.reverse();
  p.setFromPoints(pts);
  p.closePath();
  return p;
}

/**
 * Extrude a 2D shape upward with a soft bevel. Bevel bands get smooth (creased) normals, the flat
 * top cap keeps a perfectly vertical normal so large tops shade evenly (no "pillow" artefacts).
 * Result spans y ∈ [-thickness, 0] with the cap top at y = 0.
 */
export function softSlab(shape: THREE.Shape, thickness: number, bevel: number, creaseDeg: number): THREE.BufferGeometry {
  const depth = Math.max(0.001, thickness - bevel * 2);
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 10,
  });
  g.deleteAttribute('uv');
  g = toCreasedNormals(g, creaseDeg * DEG);
  // shape XY → world XZ (shape y = -z), extrusion → +Y
  g.rotateX(-Math.PI / 2);
  g.translate(0, -(depth + bevel), 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    fn.subVectors(c, b).cross(b.clone().sub(a)).normalize();
    if (Math.abs(fn.y) > 0.9995) {
      // flat cap triangle: snap to a perfectly vertical normal (sign from the existing smoothed normal)
      const ny = Math.sign(nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2)) || 1;
      for (let k = 0; k < 3; k++) nor.setXYZ(i + k, 0, ny, 0);
    }
  }
  nor.needsUpdate = true;
  return g;
}
