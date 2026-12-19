/**
 * Instanced ground scatter: grass tufts, small flowers and pebbles on walkable ground cells.
 * Deterministic from scene seed + tile id, so a layout looks identical in the Studio and the runtime.
 * Wind + creature push come from the shared world shader (sway attribute = blade height weight).
 */
import { owningHabitat } from '../core/worldLayout.ts';
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import { type ResolvedTile, cellCenterLocal, cellSize } from '../core/tiles.ts';
import { tileWaterLayout } from '../core/physical.ts';
import type { PropView } from './props.ts';
import { Rng, hashString, lerp, smoothstep } from '../core/rng.ts';
import { jitteredSpots, keepChance, meadowField } from '../core/meadow.ts';
import { leafGeo, mergeAll, sphereGeo, ensureColor, setSway } from './geometry.ts';
import type { MaterialLibrary } from './materials.ts';
import { setAoRole } from './ao.ts';

export function grassTuft(seg: [number, number] = [12, 8]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const blades = [
    { h: 0.3, w: 0.022, yaw: 0, tilt: 8 },
    { h: 0.26, w: 0.02, yaw: 2.2, tilt: 15 },
    { h: 0.23, w: 0.02, yaw: 4.3, tilt: 19 },
    { h: 0.2, w: 0.02, yaw: 1.1, tilt: 23 },
    { h: 0.17, w: 0.018, yaw: 5.1, tilt: 26 },
    { h: 0.14, w: 0.018, yaw: 3.2, tilt: 29 },
  ];
  for (const b of blades) {
    const g = leafGeo(b.w, 0.008, b.h, seg);
    g.rotateX(-Math.PI / 2); // point up
    g.translate(0, b.h / 2, 0);
    g.rotateZ((b.tilt * Math.PI) / 180);
    g.rotateY(b.yaw);
    ensureColor(g);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const col = g.attributes.color as THREE.BufferAttribute;
    const sway = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i)) / 0.3;
      const ao = 0.62 + 0.38 * Math.min(1, t * 1.3);
      col.setXYZ(i, ao, ao, ao);
      sway[i * 2] = t * 1.0;
      sway[i * 2 + 1] = 1.25;
    }
    g.setAttribute('sway', new THREE.BufferAttribute(sway, 2));
    geos.push(g);
  }
  return mergeAll(geos);
}

export function flowerHead(seg: [number, number] = [10, 6]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const p = sphereGeo(0.024, 0.009, 0.016, {}, seg);
    p.translate(0.024, 0, 0);
    p.rotateY((k / 5) * Math.PI * 2);
    geos.push(p);
  }
  const g = mergeAll(geos);
  g.translate(0, 0.1, 0);
  // a flower nods to the same gust as the grass but with its own voice: slower (class blend leans tree-ward)
  // and a capped weight, so the head stays stiff instead of flattening with the blades
  setSwayByHeight(g, 0.12, 0.82, 0.36);
  return g;
}

function flowerStem(stemColor: THREE.Color, centerColor: THREE.Color): THREE.BufferGeometry {
  const stem = new THREE.CylinderGeometry(0.006, 0.008, 0.1, 5, 1);
  stem.translate(0, 0.05, 0);
  stem.deleteAttribute('uv');
  const center = sphereGeo(0.013, 0.011, 0.013, {}, [10, 6]);
  center.translate(0, 0.104, 0);
  ensureColor(stem, 1);
  ensureColor(center, 1);
  // vertex colours carry the two tints (material colour is white)
  const tint = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const col = g.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < col.count; i++) col.setXYZ(i, c.r, c.g, c.b);
  };
  tint(stem, stemColor);
  tint(center, centerColor);
  const g = mergeAll([stem, center]);
  setSwayByHeight(g, 0.12, 0.82, 0.36);
  return g;
}

function setSwayByHeight(g: THREE.BufferGeometry, h: number, speed: number, cap = Infinity) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const sway = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    sway[i * 2] = Math.min(cap, Math.max(0, pos.getY(i)) / h);
    sway[i * 2 + 1] = speed;
  }
  g.setAttribute('sway', new THREE.BufferAttribute(sway, 2));
}

export function pebble(seg: [number, number] = [10, 7]): THREE.BufferGeometry {
  const g = sphereGeo(0.032, 0.018, 0.026, { flat: 0.4, lumps: 0.08, seed: 4 }, seg);
  g.translate(0, 0.008, 0);
  return mergeAll([g]);
}

export class Scatter {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  private geos: THREE.BufferGeometry[] = [];
  /**
   * Spatially grouped instance sets (one per habitat chunk group: the solo habitat or each of the four 3×3 habitats).
   * Grouping preserves effective culling and lets the adaptive runtime lower grass/flower/pebble density in world
   * overview without rebuilding geometry or touching logical surface state. Each mesh's instances are shuffled before
   * upload so reducing `count` draws an even subset, not only the northern tiles.
   */
  clusters: { habitatId: string; bounds: THREE.Box3; meshes: { im: THREE.InstancedMesh; kind: 'grass' | 'flowers' | 'pebbles'; baseCount: number }[] }[] = [];
  densityScale = 1;
  counts = { grass: 0, flowers: 0, pebbles: 0 };

  constructor() {
    this.group.name = 'scatter';
  }

  build(content: Content, tiles: ResolvedTile[], props: PropView[], lib: MaterialLibrary, density: number): void {
    this.clear();
    const std = content.standards.tile;
    const sc = content.tiles.scatter;
    const cs = cellSize(content.standards);
    const half = (std.size - std.gap) / 2 - 0.07;
    const blockers = props
      .filter((p) => !p.def.onWater && !(p.slot.fill.submerged ?? p.def.submerged ?? false))
      .map((p) => ({ x: p.slot.pos[0], z: p.slot.pos[2], r: p.def.footprint.radius * p.slot.scale + (p.def.model ? 0.14 : 0.07) }));
    const deckBlockers = props
      .filter((p) => p.def.walkableDeck)
      .map((p) => {
        const d = p.def.walkableDeck!;
        const s = p.slot.scale, cos = Math.cos(p.slot.yaw), sin = Math.sin(p.slot.yaw);
        const lx = d.offset[0] * s, lz = d.offset[2] * s;
        return {
          cx: p.slot.pos[0] + lx * cos + lz * sin,
          cz: p.slot.pos[2] - lx * sin + lz * cos,
          cos, sin,
          hx: (d.size[0] * s) / 2 + 0.08,
          hz: (d.size[2] * s) / 2 + (d.railThickness ?? 0.06) * s + 0.08,
        };
      });
    const grass: THREE.Matrix4[] = [];
    const grassCol: THREE.Color[] = [];
    const flowers: THREE.Matrix4[] = [];
    const flowerCol: THREE.Color[] = [];
    const pebbles: THREE.Matrix4[] = [];
    const pebbleCol: THREE.Color[] = [];
    const defaultGrass = sc.grassMaterials.map((m) => lib.color(lib.resolveDef(m).color));
    const defaultFlowers = sc.flowerColors.map((c) => lib.color(c));
    const stoneTints = ['stone', 'stone_light', 'path_stone'].map((m) => lib.color(lib.resolveDef(m).color ?? 'stone'));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

    for (const t of tiles) {
      const garden = content.materials.gardens?.[owningHabitat(content, t.id)];
      const grassTints = garden?.grass.map(c => lib.color(c)) ?? defaultGrass;
      const flowerTints = garden?.flowers.map(c => lib.color(c)) ?? defaultFlowers;
      const rng = new Rng(hashString(`${content.scene.seed}:${t.id}:scatter`));
      const type = content.tiles.types[t.typeId];
      const wl = tileWaterLayout(t, std, type?.waterShape ?? 'pond');
      const n = t.cells.length;
      const holes = wl
        ? wl.capRects.map((r) => ({ x0: r.x0 - 0.1, z0: r.z0 - 0.1, x1: r.x1 + 0.1, z1: r.z1 + 0.1 }))
        : [];
      const ok = (lx: number, lz: number) => {
        if (Math.abs(lx) > half || Math.abs(lz) > half) return false;
        for (const h of holes) if (lx > h.x0 && lx < h.x1 && lz > h.z0 && lz < h.z1) return false;
        const wx = t.origin[0] + lx, wz = t.origin[2] + lz;
        for (const d of deckBlockers) {
          const dx = wx - d.cx, dz = wz - d.cz;
          if (Math.abs(dx * d.cos - dz * d.sin) < d.hx && Math.abs(dx * d.sin + dz * d.cos) < d.hz) return false;
        }
        return !blockers.some((b) => (b.x - wx) ** 2 + (b.z - wz) ** 2 < b.r * b.r);
      };
      const clump = sc.clumping.enabled;
      const surfAt = (lx: number, lz: number) => {
        const c = Math.floor(lx / cs + n / 2), r = Math.floor(lz / cs + n / 2);
        return t.cells[r]?.[c] !== undefined ? content.tiles.surfaces[t.cells[r][c]] : undefined;
      };
      if (clump) {
        // grass in clumps and flowers in drifts, from the world position (see src/core/meadow.ts)
        const cl = sc.clumping;
        const seed = content.scene.seed;
        const owns = { x0: t.origin[0] - std.size / 2, z0: t.origin[2] - std.size / 2, x1: t.origin[0] + std.size / 2, z1: t.origin[2] + std.size / 2 };
        for (const spot of jitteredSpots(owns, cl.grass.spacing, seed * 3 + 1)) {
          const field = meadowField(spot.x, spot.z, cl.fieldScale, seed);
          if (spot.k > keepChance(field, cl.grass.floor)) continue;
          const sr = new Rng(spot.seed);
          const count = Math.max(1, Math.round(lerp(cl.grass.perClump[0], cl.grass.perClump[1], field) * density + (sr.next() - 0.5)));
          const tint = grassTints[spot.k2 < 0.5 ? 0 : grassTints.length - 1];
          const lushness = (field - 0.5) * 2 * cl.grass.lush;
          for (let j = 0; j < count; j++) {
            const lx = spot.x - t.origin[0] + sr.gauss() * cl.grass.radius, lz = spot.z - t.origin[2] + sr.gauss() * cl.grass.radius;
            const surf = surfAt(lx, lz);
            if (!surf?.ground || !ok(lx, lz) || sr.next() > surf.scatter.grass) continue;
            const k = sr.range(0.8, 1.12) * (1 + lushness * 0.35);
            p.set(t.origin[0] + lx, t.origin[1], t.origin[2] + lz);
            q.setFromAxisAngle(up, sr.range(0, Math.PI * 2));
            s.set(k, k * sr.range(0.85, 1.25) * (1 + lushness * 0.25), k);
            s.y *= sc.grassHeight;
            grass.push(m.compose(p, q, s).clone());
            grassCol.push(tint.clone().multiplyScalar(sr.range(0.94, 1.06) * (1 - 0.1 * lushness)));
          }
        }
        for (const spot of jitteredSpots(owns, cl.flowers.spacing, seed * 3 + 2)) {
          const field = meadowField(spot.x, spot.z, cl.fieldScale, seed);
          if (spot.k > cl.flowers.chance * density * smoothstep(0.3, 0.75, field)) continue;
          const fr = new Rng(spot.seed);
          const main = Math.floor(spot.k2 * flowerTints.length) % flowerTints.length;
          const accent = (main + 1 + fr.int(0, Math.max(0, flowerTints.length - 2))) % flowerTints.length;
          const count = fr.int(cl.flowers.perDrift[0], cl.flowers.perDrift[1]);
          for (let j = 0; j < count; j++) {
            const lx = spot.x - t.origin[0] + fr.gauss() * cl.flowers.radius, lz = spot.z - t.origin[2] + fr.gauss() * cl.flowers.radius;
            const surf = surfAt(lx, lz);
            if (!surf?.ground || surf.scatter.flowers <= 0 || !ok(lx, lz)) continue;
            const k = fr.range(0.82, 1.18);
            p.set(t.origin[0] + lx, t.origin[1], t.origin[2] + lz);
            q.setFromAxisAngle(up, fr.range(0, Math.PI * 2));
            s.set(k, k * fr.range(0.9, 1.15), k);
            flowers.push(m.compose(p, q, s).clone());
            flowerCol.push(flowerTints[fr.next() < cl.flowers.accent ? accent : main].clone());
          }
        }
      }
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const surf = content.tiles.surfaces[t.cells[r][c]];
          if (!surf?.ground) continue;
          const [cx, cz] = cellCenterLocal(c, r, content.standards);
          const place = (count: number, fn: (lx: number, lz: number) => void) => {
            const whole = Math.floor(count);
            const total = whole + (rng.next() < count - whole ? 1 : 0);
            for (let k = 0; k < total; k++) {
              for (let attempt = 0; attempt < 4; attempt++) {
                const lx = cx + rng.range(-0.5, 0.5) * cs, lz = cz + rng.range(-0.5, 0.5) * cs;
                if (ok(lx, lz)) { fn(lx, lz); break; }
              }
            }
          };
          place((clump ? sc.clumping.grass.singles : sc.grassPerCell) * surf.scatter.grass * density, (lx, lz) => {
            const k = rng.range(0.75, 1.3) * (clump ? 0.88 : 1);
            p.set(t.origin[0] + lx, t.origin[1], t.origin[2] + lz);
            q.setFromAxisAngle(up, rng.range(0, Math.PI * 2));
            s.set(k, k * rng.range(0.8, 1.25), k);
            s.y *= sc.grassHeight;
            grass.push(m.compose(p, q, s).clone());
            grassCol.push(rng.pick(grassTints).clone().multiplyScalar(rng.range(0.92, 1.08)));
          });
          place(clump ? 0 : sc.flowersPerCell * surf.scatter.flowers * density, (lx, lz) => {
            const k = rng.range(0.8, 1.2);
            p.set(t.origin[0] + lx, t.origin[1], t.origin[2] + lz);
            q.setFromAxisAngle(up, rng.range(0, Math.PI * 2));
            s.set(k, k, k);
            flowers.push(m.compose(p, q, s).clone());
            flowerCol.push(rng.pick(flowerTints).clone());
          });
          place(sc.pebblesPerCell * surf.scatter.pebbles * density, (lx, lz) => {
            const k = rng.range(0.6, 1.4);
            p.set(t.origin[0] + lx, t.origin[1], t.origin[2] + lz);
            q.setFromAxisAngle(up, rng.range(0, Math.PI * 2));
            s.set(k, k * rng.range(0.7, 1.1), k);
            pebbles.push(m.compose(p, q, s).clone());
            pebbleCol.push(rng.pick(stoneTints).clone());
          });
        }
      }
    }
    const tileHabitat = new Map<string, string>();
    for (const t of tiles) {
      const sep = t.id.indexOf(':');
      tileHabitat.set(`${t.placement.x},${t.placement.z}`, sep > 0 ? t.id.slice(0, sep) : (content.scene.meta.id || 'primary'));
    }
    const habitatOf = (mm: THREE.Matrix4): string => {
      const x = mm.elements[12], z = mm.elements[14];
      return tileHabitat.get(`${Math.floor(x / std.size + 0.5)},${Math.floor(z / std.size + 0.5)}`) ?? (content.scene.meta.id || 'primary');
    };
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], cols: THREE.Color[] | null, name: string, kind: 'grass' | 'flowers' | 'pebbles', cast = false) => {
      if (!mats.length) return;
      // Group by habitat, then deterministically shuffle within each group so a partial draw is spatially even.
      const groups = new Map<string, { m: THREE.Matrix4; c: THREE.Color | null }[]>();
      mats.forEach((mm, i) => {
        const id = habitatOf(mm);
        const list = groups.get(id) ?? [];
        list.push({ m: mm, c: cols ? cols[i] : null });
        groups.set(id, list);
      });
      for (const [habitatId, list] of groups) {
        const seed = hashString(`scatter:${content.scene.seed}:${habitatId}:${name}`);
        const order = list.map((_, i) => i);
        const rng = new Rng(seed);
        for (let i = order.length - 1; i > 0; i--) {
          const j = rng.int(0, i);
          [order[i], order[j]] = [order[j], order[i]];
        }
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        const bounds = new THREE.Box3();
        order.forEach((src, i) => {
          const item = list[src];
          im.setMatrixAt(i, item.m);
          if (item.c) im.setColorAt(i, item.c);
          const x = item.m.elements[12], y = item.m.elements[13], z = item.m.elements[14];
          bounds.expandByPoint(new THREE.Vector3(x - 0.35, Math.min(0, y - 0.05), z - 0.35));
          bounds.expandByPoint(new THREE.Vector3(x + 0.35, y + 0.55, z + 0.35));
        });
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.castShadow = cast;
        im.receiveShadow = true;
        // grass, flowers and pebbles are a few centimetres tall: not occluders. Drawing them into the AO G-buffer re-submits
        // a third of the scene's triangles for no visible occlusion; the baked ground light already darkens their roots.
        setAoRole(im, 'skip');
        im.name = `${name}:${habitatId}`;
        im.computeBoundingSphere();
        this.group.add(im);
        this.meshes.push(im);
        let cluster = this.clusters.find((c) => c.habitatId === habitatId);
        if (!cluster) { cluster = { habitatId, bounds: new THREE.Box3(), meshes: [] }; this.clusters.push(cluster); }
        cluster.bounds.union(bounds);
        cluster.meshes.push({ im, kind, baseCount: list.length });
      }
    };
    const tuft = grassTuft(sc.detail.grassBlade), head = flowerHead(sc.detail.petal), peb = pebble(sc.detail.pebble);
    const stem = flowerStem(lib.color(lib.resolveDef('stem').color), lib.color('flower_center'));
    this.geos.push(tuft, head, stem, peb);
    // White base materials: palette tints arrive as instance colours (grass, flowers, pebbles).
    mk(tuft, lib.get('scatter_blade'), grass, grassCol, 'grass', 'grass');
    mk(head, lib.get('scatter_petal'), flowers, flowerCol, 'flower-heads', 'flowers');
    mk(stem, lib.get('scatter_white'), flowers, null, 'flower-stems', 'flowers');
    mk(peb, lib.get('scatter_white'), pebbles, pebbleCol, 'pebbles', 'pebbles');
    this.counts = { grass: grass.length, flowers: flowers.length, pebbles: pebbles.length };
    this.applyDensity();
  }

  /** Hide clusters whose habitat is outside the camera (adaptive runtime); logical scatter state is untouched. */
  setVisibility(isVisible: (habitatId: string) => boolean): void {
    for (const c of this.clusters) {
      const v = isVisible(c.habitatId);
      for (const m of c.meshes) m.im.visible = v;
    }
  }

  /** Draw fraction for instanced scatter (1 = full; overview uses the adaptive vegetation budget). */
  setDensity(scale: number): void {
    this.densityScale = Math.max(0, Math.min(1, scale));
    this.applyDensity();
  }

  private applyDensity(): void {
    for (const c of this.clusters) {
      for (const m of c.meshes) m.im.count = Math.max(0, Math.min(m.baseCount, Math.round(m.baseCount * this.densityScale)));
    }
  }

  clear(): void {
    for (const im of this.meshes) {
      this.group.remove(im);
      im.dispose();
    }
    this.geos.forEach((g) => g.dispose());
    this.meshes = [];
    this.geos = [];
    this.clusters = [];
    this.densityScale = 1;
  }
}
