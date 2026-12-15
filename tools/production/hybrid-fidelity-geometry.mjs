// Geometry helpers for tools/production/hybrid-fidelity.mjs: surface sampling and closest-point queries on a triangle soup.
// Pure Node, no dependencies. Positions are metres in the runtime frame.

/** Deterministic PRNG so two audit runs sample the same points. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Area-weighted uniform samples of a triangle soup (positions xyz Float32/64Array, indices Uint32Array). Returns Float32Array xyz. */
export function sampleSurface(pos, idx, count, seed = 1) {
  const triCount = idx.length / 3;
  const cdf = new Float64Array(triCount);
  let total = 0;
  for (let t = 0; t < triCount; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    total += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    cdf[t] = total;
  }
  const rnd = mulberry32(seed);
  const out = new Float32Array(count * 3);
  for (let s = 0; s < count; s++) {
    const r = rnd() * total;
    let lo = 0, hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    const a = idx[lo * 3] * 3, b = idx[lo * 3 + 1] * 3, c = idx[lo * 3 + 2] * 3;
    let u = rnd(), v = rnd();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    out[s * 3] = pos[a] * w + pos[b] * u + pos[c] * v;
    out[s * 3 + 1] = pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v;
    out[s * 3 + 2] = pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v;
  }
  return { points: out, area: total };
}

/** Squared distance from p to triangle abc (Ericson, Real-Time Collision Detection 5.1.5). */
function sqDistPointTriangle(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const dx = apx - v * abx, dy = apy - v * aby, dz = apz - v * abz;
    return dx * dx + dy * dy + dz * dz;
  }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const dx = apx - w * acx, dy = apy - w * acy, dz = apz - w * acz;
    return dx * dx + dy * dy + dz * dz;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    const dx = bpx - w * (cx - bx), dy = bpy - w * (cy - by), dz = bpz - w * (cz - bz);
    return dx * dx + dy * dy + dz * dz;
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom, w = vc * denom;
  const dx = apx - abx * v - acx * w, dy = apy - aby * v - acy * w, dz = apz - abz * v - acz * w;
  return dx * dx + dy * dy + dz * dz;
}

/** Uniform grid over triangles; `distance(x,y,z)` is the exact distance to the nearest triangle. */
export class TriangleGrid {
  constructor(pos, idx, cell = 0.05) {
    this.pos = pos;
    this.idx = idx;
    this.cell = cell;
    let minx = Infinity, miny = Infinity, minz = Infinity, maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      minx = Math.min(minx, pos[i]); maxx = Math.max(maxx, pos[i]);
      miny = Math.min(miny, pos[i + 1]); maxy = Math.max(maxy, pos[i + 1]);
      minz = Math.min(minz, pos[i + 2]); maxz = Math.max(maxz, pos[i + 2]);
    }
    this.min = [minx, miny, minz];
    this.dim = [Math.floor((maxx - minx) / cell) + 1, Math.floor((maxy - miny) / cell) + 1, Math.floor((maxz - minz) / cell) + 1];
    const cells = new Map();
    const tris = idx.length / 3;
    for (let t = 0; t < tris; t++) {
      const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
      const lo = [0, 1, 2].map((k) => Math.floor((Math.min(pos[a + k], pos[b + k], pos[c + k]) - this.min[k]) / cell));
      const hi = [0, 1, 2].map((k) => Math.floor((Math.max(pos[a + k], pos[b + k], pos[c + k]) - this.min[k]) / cell));
      for (let x = lo[0]; x <= hi[0]; x++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let z = lo[2]; z <= hi[2]; z++) {
            const key = (x * this.dim[1] + y) * this.dim[2] + z;
            const list = cells.get(key);
            if (list) list.push(t);
            else cells.set(key, [t]);
          }
    }
    this.cells = cells;
  }

  distance(px, py, pz, limit = 1) {
    const { pos, idx, cell, min, dim } = this;
    const cx = Math.floor((px - min[0]) / cell), cy = Math.floor((py - min[1]) / cell), cz = Math.floor((pz - min[2]) / cell);
    let best = Infinity;
    const maxRing = Math.ceil(limit / cell);
    for (let r = 0; r <= maxRing; r++) {
      if (r > 0 && best <= ((r - 1) * cell) ** 2) break;
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || x >= dim[0]) continue;
        for (let y = cy - r; y <= cy + r; y++) {
          if (y < 0 || y >= dim[1]) continue;
          for (let z = cz - r; z <= cz + r; z++) {
            if (z < 0 || z >= dim[2]) continue;
            if (Math.max(Math.abs(x - cx), Math.abs(y - cy), Math.abs(z - cz)) !== r) continue;
            const list = this.cells.get((x * dim[1] + y) * dim[2] + z);
            if (!list) continue;
            for (const t of list) {
              const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
              const d = sqDistPointTriangle(px, py, pz, pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2]);
              if (d < best) best = d;
            }
          }
        }
      }
    }
    return Math.sqrt(Math.min(best, limit * limit));
  }
}

/** Nearest-vertex distance with a point grid (positions only). */
export class PointGrid {
  constructor(pos, cell = 0.02) {
    this.pos = pos;
    this.cell = cell;
    this.cells = new Map();
    this.min = [Infinity, Infinity, Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) this.min[k] = Math.min(this.min[k], pos[i + k]);
    for (let i = 0; i < pos.length; i += 3) {
      const key = this.key(Math.floor((pos[i] - this.min[0]) / cell), Math.floor((pos[i + 1] - this.min[1]) / cell), Math.floor((pos[i + 2] - this.min[2]) / cell));
      const list = this.cells.get(key);
      if (list) list.push(i);
      else this.cells.set(key, [i]);
    }
  }
  key(x, y, z) { return (x + 4096) * 16777216 + (y + 4096) * 4096 + (z + 4096); }
  nearest(px, py, pz, limit = 0.2) {
    const { pos, cell, min } = this;
    const cx = Math.floor((px - min[0]) / cell), cy = Math.floor((py - min[1]) / cell), cz = Math.floor((pz - min[2]) / cell);
    let best = Infinity;
    const maxRing = Math.ceil(limit / cell);
    for (let r = 0; r <= maxRing; r++) {
      if (r > 0 && best <= ((r - 1) * cell) ** 2) break;
      for (let x = cx - r; x <= cx + r; x++)
        for (let y = cy - r; y <= cy + r; y++)
          for (let z = cz - r; z <= cz + r; z++) {
            if (Math.max(Math.abs(x - cx), Math.abs(y - cy), Math.abs(z - cz)) !== r) continue;
            const list = this.cells.get(this.key(x, y, z));
            if (!list) continue;
            for (const i of list) {
              const d = (pos[i] - px) ** 2 + (pos[i + 1] - py) ** 2 + (pos[i + 2] - pz) ** 2;
              if (d < best) best = d;
            }
          }
    }
    return Math.sqrt(best);
  }
}

export function percentiles(values, ps = [0.5, 0.9, 0.95, 0.99, 0.999]) {
  const a = Float64Array.from(values).sort();
  const out = { n: a.length, mean: a.reduce((s, v) => s + v, 0) / a.length, max: a[a.length - 1] };
  for (const p of ps) out[`p${p * 100}`] = a[Math.min(a.length - 1, Math.floor(p * a.length))];
  return out;
}

/** Number of connected components of a triangle soup after welding positions that coincide within `tol`. */
export function componentCount(pos, idx, tol = 1e-6) {
  const n = pos.length / 3;
  const weld = new Int32Array(n);
  const map = new Map();
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(pos[i * 3] / tol)},${Math.round(pos[i * 3 + 1] / tol)},${Math.round(pos[i * 3 + 2] / tol)}`;
    const hit = map.get(key);
    if (hit === undefined) { map.set(key, i); weld[i] = i; } else weld[i] = hit;
  }
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const used = new Uint8Array(n);
  for (let t = 0; t < idx.length; t += 3) {
    const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]];
    used[a] = used[b] = used[c] = 1;
    const ra = find(a), rb = find(b), rc = find(c);
    parent[rb] = ra;
    parent[find(rc)] = find(ra);
  }
  const roots = new Set();
  for (let i = 0; i < n; i++) if (used[i]) roots.add(find(i));
  return roots.size;
}
