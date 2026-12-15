/**
 * World camera math — pure, deterministic helpers shared by the orthographic WorldCameraController, the adaptive
 * runtime and the World Scalability Lab. No three.js objects, no DOM: Node-testable.
 *
 * Screen/view convention: `u` grows to screen-right, `v` grows to screen-up (orthographic view units = world metres).
 * The camera looks at `target` (always on the ground plane y = 0) from `target + dir * CAMERA_DISTANCE`.
 * Yaw and pitch are fixed by the content composition; nothing here mutates them from player input.
 */

export type Vec3 = readonly [number, number, number];
export type Vec2 = readonly [number, number];

export interface CameraBasis {
  /** Unit vector from the target toward the camera. */
  dir: Vec3;
  /** Screen-right in world space (horizontal). */
  right: Vec3;
  /** Screen-up in world space (has a vertical component cos(pitch)). */
  up: Vec3;
}

export type WorldViewProfile = 'close' | 'habitat' | 'world';

/** Distance of the orthographic camera eye from its ground target. Large enough to keep the whole 6×6 world inside near/far. */
export const CAMERA_EYE_DISTANCE = 72;
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 200;

const DEG = Math.PI / 180;

export function cameraBasis(yawDeg: number, pitchDeg: number): CameraBasis {
  const y = yawDeg * DEG;
  const p = pitchDeg * DEG;
  const sy = Math.sin(y), cy = Math.cos(y), sp = Math.sin(p), cp = Math.cos(p);
  return {
    dir: [sy * cp, sp, cy * cp],
    right: [cy, 0, -sy],
    // up = cross(right, forward), forward = -dir
    up: [-sy * sp, cp, -cy * sp],
  };
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Project a world point relative to a ground target into orthographic view units (u right, v up). */
export function projectToView(point: Vec3, target: Vec3, basis: CameraBasis): { u: number; v: number } {
  const dx = point[0] - target[0], dy = point[1] - target[1], dz = point[2] - target[2];
  return { u: dx * basis.right[0] + dz * basis.right[2], v: dx * basis.up[0] + dy * basis.up[1] + dz * basis.up[2] };
}

/**
 * Horizontal ground displacement (dx, dz) that produces the requested change in the projected view coordinates
 * (rhsU, rhsV) of a fixed world point when the camera target is moved. Because right/up have a non-zero horizontal
 * projection for any pitch in (0°, 90°), the 2×2 system is invertible there.
 */
export function solveGroundDelta(rhsU: number, rhsV: number, basis: CameraBasis): [number, number] {
  const a = basis.right[0], b = basis.right[2];
  const c = basis.up[0], d = basis.up[2];
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-8) return [0, 0];
  return [(rhsU * d - b * rhsV) / det, (a * rhsV - rhsU * c) / det];
}

export interface FitResult {
  /** Vertical orthographic extent (world metres visible from bottom to top of the viewport). */
  height: number;
  /** Ground target that centres the projected fit points. */
  target: [number, number];
  /** Projected horizontal/vertical range of the points before centering. */
  rangeU: number;
  rangeV: number;
}

/**
 * Vertical orthographic extent that keeps every point inside `margin` of the viewport (margin 0.9 = 5% safe border
 * on each side). Uses projection, never camera distance: an orthographic camera has no perspective shrinking.
 */
export function fitViewHeight(points: readonly Vec3[], yawDeg: number, pitchDeg: number, aspect: number, margin = 0.9): FitResult {
  const basis = cameraBasis(yawDeg, pitchDeg);
  const safeAspect = Math.max(0.1, aspect);
  const safeMargin = Math.min(0.995, Math.max(0.3, margin));
  if (!points.length) return { height: 10, target: [0, 0], rangeU: 0, rangeV: 0 };
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity, sx = 0, sz = 0;
  for (const p of points) {
    const { u, v } = projectToView(p, [0, 0, 0], basis);
    minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    sx += p[0]; sz += p[2];
  }
  const rangeU = maxU - minU, rangeV = maxV - minV;
  const height = Math.max(0.5, Math.max(rangeV, rangeU / safeAspect) / safeMargin);
  // Centre the projected bounding box on the target. T0 = mean ground position (y = 0); moving it by δ shifts the
  // projected range centre by -δ·right / -δ·up. T0 itself projects to (meanU, meanXZ·up) — its y is zero, while the
  // points can have height — so δ must cancel the range centre measured relative to T0.
  const centreU = (minU + maxU) / 2, centreV = (minV + maxV) / 2;
  const mx = sx / points.length, mz = sz / points.length;
  const meanU = mx * basis.right[0] + mz * basis.right[2]; // right has no y component
  const t0Up = mx * basis.up[0] + mz * basis.up[2];
  const [dx, dz] = solveGroundDelta(centreU - meanU, centreV - t0Up, basis);
  const target: [number, number] = [mx + dx, mz + dz];
  return { height, target, rangeU, rangeV };
}

/** Height in screen pixels of a world-space vertical extent at the current orthographic view height. */
export function projectedPixelHeight(worldHeight: number, viewHeight: number, viewportHeightPx: number): number {
  return (worldHeight / Math.max(1e-6, viewHeight)) * viewportHeightPx;
}

/**
 * Target ground point that keeps the world point under the cursor fixed while the view height changes by
 * `newHeight / oldHeight`. Derived from the orthographic projection, independent of the viewport aspect.
 */
export function zoomTargetForCursor(
  target: readonly [number, number],
  anchor: readonly [number, number],
  oldHeight: number,
  newHeight: number,
  yawDeg: number,
  pitchDeg: number,
): [number, number] {
  const basis = cameraBasis(yawDeg, pitchDeg);
  const p: Vec3 = [anchor[0], 0, anchor[1]];
  const t: Vec3 = [target[0], 0, target[1]];
  const { u, v } = projectToView(p, t, basis);
  const k = newHeight / Math.max(1e-6, oldHeight);
  const [dx, dz] = solveGroundDelta((1 - k) * u, (1 - k) * v, basis);
  return [target[0] + dx, target[1] + dz];
}

/** Ground displacement that keeps the world under a screen drag (pixels, screen y down) fixed under the cursor. */
export function panTargetForDrag(
  target: readonly [number, number],
  dxPx: number,
  dyPx: number,
  viewHeight: number,
  viewportHeightPx: number,
  yawDeg: number,
  pitchDeg: number,
): [number, number] {
  const basis = cameraBasis(yawDeg, pitchDeg);
  const s = viewHeight / Math.max(1, viewportHeightPx);
  // Moving the camera target by δ changes projected points by -proj(δ); to make content follow the cursor (+dx right,
  // +dy down) we want proj(δ) = (-dx·s, +dy·s).
  const [ddx, ddz] = solveGroundDelta(-dxPx * s, dyPx * s, basis);
  return [target[0] + ddx, target[1] + ddz];
}

export interface PanBounds {
  minX: number; maxX: number; minZ: number; maxZ: number;
}

/**
 * Zoom-dependent pan limits. The view rectangle's world extents are projected from the orthographic frustum; the
 * ground target is clamped so the visible rectangle cannot leave the world bounds expanded by `panMargin`. When the
 * view is wider than the world on an axis, that axis is centred (free pan would only show empty space).
 */
export function clampPanTarget(
  target: readonly [number, number],
  bounds: PanBounds,
  viewHeight: number,
  aspect: number,
  yawDeg: number,
  pitchDeg: number,
  panMargin = 0.8,
): [number, number] {
  // The look-at target may travel anywhere inside the world footprint plus a small edge margin, at every zoom level.
  // An earlier view-extent clamp forced the target to the world centre whenever the orthographic frustum was nearly as
  // wide as the world — which made focusHabitat() impossible for the outer habitats at their fitted height. Free pan is
  // the requirement: framing/focus chooses a target, and the player's drag is only bounded by the world bounds + margin.
  void viewHeight; void aspect; void yawDeg; void pitchDeg;
  const minX = bounds.minX - panMargin, maxX = bounds.maxX + panMargin;
  const minZ = bounds.minZ - panMargin, maxZ = bounds.maxZ + panMargin;
  return [Math.min(maxX, Math.max(minX, target[0])), Math.min(maxZ, Math.max(minZ, target[1]))];
}

export interface ViewThresholds {
  closeVisibleMax: number;
  worldMinVisible: number;
  closeHeightFactor: number;
  worldHeightFactor: number;
  hysteresisTiles: number;
}

/**
 * Screen-space view profile classification with hysteresis. A habitat view is the default; close-up needs few visible
 * tiles AND a zoomed-in orthographic height; world overview needs most tiles visible or a view height close to the
 * whole-world fit. `prev` widens the thresholds so small pans/zooms do not flicker between labels.
 */
export function classifyViewProfile(
  visibleTiles: number,
  viewHeight: number,
  habitatHeight: number,
  worldHeight: number,
  prev: WorldViewProfile | null,
  t: ViewThresholds,
): WorldViewProfile {
  const worldMin = t.worldMinVisible - (prev === 'world' ? t.hysteresisTiles : 0);
  // Close-up is a zoom/height band, not a tile count: in a dense four-habitat world even a tight close-up around one
  // creature still sees several neighbouring 2 m tiles, while the one-habitat default view is far above the band.
  // Once close, a small zoom-out keeps the label until the close-up height band is clearly left.
  const closeEnter = viewHeight <= habitatHeight * t.closeHeightFactor * 1.04;
  const closeStay = viewHeight <= habitatHeight * t.closeHeightFactor * 1.3;
  if (prev === 'close' ? closeStay : closeEnter) return 'close';
  // World overview needs the whole-world zoom band. A high visible-tile count alone is not enough: in a connected 2×2
  // world the habitat-fit orthographic frustum naturally sees neighbouring tiles, so the old visible-only rule labelled
  // an outer-habitat focus as "world" and applied world LOD/shadows at a habitat framing.
  const worldByHeight = viewHeight >= worldHeight * t.worldHeightFactor;
  const worldByVisible = visibleTiles >= worldMin && viewHeight >= worldHeight * t.worldHeightFactor * 0.8;
  if (worldByHeight || worldByVisible) return 'world';
  if (prev === 'world' && viewHeight > worldHeight * (t.worldHeightFactor - 0.08)) return 'world';
  return 'habitat';
}

export interface CameraState {
  version: 1;
  /** Ground look-at point x,z (metres). */
  x: number;
  z: number;
  /** Orthographic vertical extent in world metres (smaller = closer). */
  viewHeight: number;
}

export function parseCameraState(raw: unknown): CameraState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1) return null;
  const x = Number(r.x), z = Number(r.z), viewHeight = Number(r.viewHeight);
  if (![x, z, viewHeight].every((n) => Number.isFinite(n))) return null;
  if (viewHeight <= 0.2 || viewHeight > 200) return null;
  return { version: 1, x, z, viewHeight };
}

export function roundCameraState(s: CameraState): CameraState {
  return { version: 1, x: +s.x.toFixed(3), z: +s.z.toFixed(3), viewHeight: +s.viewHeight.toFixed(3) };
}
