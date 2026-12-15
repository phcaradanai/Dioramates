/**
 * Repeatable review captures for candidates (Review workspace + scripted runs). Every capture freezes
 * the clock at a fixed hour, uses a fixed 1280×800 frame, and leaves the Studio exactly as it was.
 * Nothing here writes content: candidates are created through the API and approved only by a human.
 */
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import { validateContent } from '../core/validate.ts';
import { checkConnections, resolveTiles } from '../core/tiles.ts';
import type { Viewport } from './viewport.ts';
import type { Store } from './store.ts';
import { variantSwapTest } from '../core/invariants.ts';

export interface Shot {
  name: string;
  url: string;
  /** Optional annotation drawn on the contact sheet only (never in the runtime): a ring at this point of the frame, 0..1 from the top-left */
  mark?: { x: number; y: number };
}
export const SHOT_W = 1280;
export const SHOT_H = 800;
export const HOURS = { day: 12.4, goldenHour: 17.7, night: 22.7 } as const;

/** Freeze the clock at `hour` and let the world settle (light, clouds, fireflies, butterflies). */
export function settle(vp: Viewport, hour: number, seconds = 1.5): void {
  const w = vp.world;
  w.clock.paused = true;
  w.clock.hour = hour;
  for (let i = 0; i < seconds * 10; i++) w.update(0.1);
}

function withState<T>(vp: Viewport, fn: () => T): T {
  const w = vp.world;
  const prev = { hour: w.clock.hour, paused: w.clock.paused, sil: w.silhouette };
  try {
    return fn();
  } finally {
    w.silhouette = prev.sil;
    w.clock.paused = prev.paused;
    w.clock.hour = prev.hour;
    w.applyLighting();
  }
}

/** The hero view of the scene at a fixed hour. */
export function sceneShot(vp: Viewport, name: string, hour: number, opts: { tools?: boolean } = {}): Shot {
  return withState(vp, () => {
    vp.applyPreset(vp.world.content.environment.camera.default);
    settle(vp, hour);
    return { name, url: vp.captureSized(SHOT_W, SHOT_H, opts) };
  });
}

export function sceneShots(vp: Viewport): Shot[] {
  const env = vp.world.content.environment;
  const shots = [sceneShot(vp, 'scene-day', HOURS.day), sceneShot(vp, 'scene-golden-hour', HOURS.goldenHour), sceneShot(vp, 'scene-night', HOURS.night)];
  const top = env.camera.presets.top ? 'top' : env.camera.default;
  shots.push(
    withState(vp, () => {
      vp.applyPreset(top);
      settle(vp, HOURS.day, 0.6);
      vp.setOverlay('nav', true);
      vp.setOverlay('edges', true);
      const url = vp.captureSized(SHOT_W, SHOT_H, { tools: true });
      vp.setOverlay('nav', false);
      vp.applyPreset(env.camera.default);
      return { name: 'validation-overlay-top', url };
    }),
  );
  return shots;
}

/** Variant lineup, flat-ink silhouette lineup and two portraits (day + night glow). */
export function creatureShots(vp: Viewport): Shot[] {
  const w = vp.world;
  return withState(vp, () => {
    const out: Shot[] = [];
    vp.setLineup(true);
    settle(vp, HOURS.day, 0.8);
    out.push({ name: 'variants-lineup', url: vp.captureSized(SHOT_W, SHOT_H, { tools: true }) });
    w.silhouette = true;
    out.push({ name: 'variants-silhouette', url: vp.captureSized(SHOT_W, SHOT_H, { tools: true }) });
    w.silhouette = false;
    vp.frameLineup(0);
    out.push({ name: 'portrait-day', url: vp.captureSized(SHOT_W, SHOT_H) });
    settle(vp, HOURS.night, 1);
    out.push({ name: 'portrait-night-glow', url: vp.captureSized(SHOT_W, SHOT_H) });
    vp.setLineup(false);
    return out;
  });
}

/**
 * Fixed camera set for creature review: azimuth is measured from the creature's front, elevation from the ground.
 * Used for every before/after comparison so two captures of the same asset are directly comparable.
 */
export const TURNTABLE = [
  { id: 'front', az: 0, el: 10 },
  { id: 'three-quarter-left', az: 38, el: 22 },
  { id: 'side', az: 90, el: 8 },
  { id: 'back', az: 180, el: 12 },
  { id: 'three-quarter-right', az: -38, el: 22 },
  { id: 'top', az: 0, el: 72 },
] as const;

/** A variant of the lineup photographed from the fixed TURNTABLE cameras (consistent distance, light and size). */
export function creatureTurntable(vp: Viewport, opts: { variant?: number; hour?: number; size?: [number, number] } = {}): Shot[] {
  const w = vp.world;
  const [sw, sh] = opts.size ?? [640, 480];
  return withState(vp, () => {
    vp.setLineup(true);
    settle(vp, opts.hour ?? HOURS.day, 0.8);
    const out: Shot[] = [];
    try {
      for (const v of TURNTABLE) {
        vp.lineupAngle = { az: v.az, el: v.el };
        vp.frameLineup(opts.variant ?? 0); // captureSized re-applies this same framing, so the camera cannot drift
        out.push({ name: `turntable-${v.id}`, url: vp.captureSized(sw, sh) });
      }
    } finally {
      vp.lineupAngle = { az: 0, el: 12 };
      vp.setLineup(false);
      vp.applyPreset(w.content.environment.camera.default);
    }
    return out;
  });
}

/** What a motion strip measured, frame by frame, plus the verdict on the planted feet. */
export interface MotionTrace {
  t: number[];
  speed: number[];
  lean: number[];
  squash: number[];
  lift: number[];
  footL: number[];
  footR: number[];
  reachL: number[];
  reachR: number[];
}
export interface MotionStrip {
  shots: Shot[];
  trace: MotionTrace;
  /** Frames in which a foot was down and the one before it was too (so its world position should not move) */
  plantedFrames: number;
  /** The most any planted foot moved along the walking direction in one frame (u), and what the body moved then */
  plantedDriftMax: number;
  bodyStepMean: number;
  /** Seconds between the walk being asked for and the first frame it actually moved (the crouch) */
  startDelay: number;
  note: string;
}

/**
 * A start, a walk and a stop of the creature photographed from the side at a fixed cadence, with the pose trace of the
 * same run. It uses the real agent (path following, speed easing, wind-up, animator, gait, rig), on the longest straight
 * stretch of walkable ground nearest the camera, so what it shows is what the runtime does. Leaves the Studio as it was.
 */
export function motionStrip(vp: Viewport, opts: { size?: [number, number]; every?: number; hour?: number; settleSeconds?: number } = {}): MotionStrip | null {
  const w = vp.world;
  const agent = w.agents[0];
  if (!agent) return null;
  const [sw, sh] = opts.size ?? [340, 255];
  const every = opts.every ?? 0.25;
  const DT = 1 / 60;
  return withState(vp, () => {
    // the straight walkable run (one row of nav cells, no steps) that is longest, preferring rows near the camera
    const rows = new Map<number, typeof w.nav.cells extends Map<string, infer C> ? C[] : never>();
    for (const c of w.nav.cells.values()) if (c.walkable) (rows.get(c.gz) ?? rows.set(c.gz, []).get(c.gz)!).push(c);
    let best: { z: number; y: number; x0: number; x1: number; n: number } | null = null;
    for (const [, cells] of rows) {
      cells.sort((a, b) => a.gx - b.gx);
      let from = 0;
      for (let i = 1; i <= cells.length; i++) {
        const broke = i === cells.length || cells[i].gx !== cells[i - 1].gx + 1 || Math.abs(cells[i].y - cells[i - 1].y) > 0.02;
        if (!broke) continue;
        const n = i - from;
        const run = { z: cells[from].z, y: cells[from].y, x0: cells[from].x, x1: cells[i - 1].x, n };
        if (!best || run.n > best.n + 2 || (run.n >= best.n - 2 && run.z > best.z)) best = run;
        from = i;
      }
    }
    if (!best || best.n < 6) return null;

    const saved = { pos: agent.pos.clone(), yaw: agent.yaw, paused: agent.paused, target: w.playerTarget?.clone() ?? null, mode: w.cameraMode, fov: w.camera.fov };
    const out: MotionStrip = {
      shots: [],
      trace: { t: [], speed: [], lean: [], squash: [], lift: [], footL: [], footR: [], reachL: [], reachR: [] },
      plantedFrames: 0,
      plantedDriftMax: 0,
      bodyStepMean: 0,
      startDelay: 0,
      note: '',
    };
    try {
      settle(vp, opts.hour ?? HOURS.day, 0.6);
      agent.paused = true; // the brain stays out of it; path following goes on
      agent.stop();
      agent.speed = 0;
      agent.pos.set(best.x0, best.y, best.z);
      agent.yaw = Math.PI / 2; // facing +x, so it walks left to right across the frame
      agent.anim.setBase('idle');
      for (let i = 0; i < 90; i++) w.update(DT); // a moment of standing still: breathing, blinking

      // camera: a side view from the +z side, far enough back to hold the whole run
      const walkLen = Math.min((best.n - 1) * w.nav.cs, 2);
      const xMid = best.x0 + walkLen / 2;
      const fov = 28;
      const aspect = sw / sh;
      // far enough back that the creature, which is a unit wide, starts and ends the walk inside the frame
      const dist = Math.min(6.5, Math.max(2.6, ((walkLen + 1.6) * 1.2) / (2 * Math.tan((fov * Math.PI) / 360) * aspect)));
      w.cameraMode = 'external';
      w.camera.fov = fov;
      w.camera.updateProjectionMatrix();
      w.camera.position.set(xMid, best.y + dist * 0.3, best.z + dist);
      w.camera.lookAt(xMid, best.y + 0.28, best.z);
      vp.controls.target.set(xMid, best.y + 0.28, best.z);

      w.playerTarget = new THREE.Vector3(best.x0 + walkLen, best.y, best.z);
      const frameEvery = Math.max(1, Math.round(every / DT));
      let frame = 0, restSince = 0, moved = false;
      const walkStarted = agent.goto({ do: 'goto', target: 'player' });
      if (!walkStarted) throw new Error('no path along the chosen run');
      // the planted-foot check reads the REAL foot meshes' world positions, after the rig has applied everything
      const prevFoot: (THREE.Vector2 | null)[] = [null, null];
      const fw = new THREE.Vector3();
      let drifts = 0, steps = 0, yawPrev = agent.yaw;
      const bodyPrev = new THREE.Vector2(agent.pos.x, agent.pos.z);
      let started = false;
      for (let i = 0; i < 60 * 9; i++) {
        w.update(DT);
        const pose = agent.pose;
        const reach = agent.anim.reach;
        const t = frame * DT;
        const tr = out.trace;
        tr.t.push(t); tr.speed.push(agent.speed); tr.lean.push(pose.lean); tr.squash.push(pose.squash); tr.lift.push(pose.lift);
        tr.footL.push(pose.footL); tr.footR.push(pose.footR); tr.reachL.push(reach[0]); tr.reachR.push(reach[1]);
        if (!started && agent.speed > 0.05) { started = true; out.startDelay = t; }
        const yawRate = Math.abs(Math.atan2(Math.sin(agent.yaw - yawPrev), Math.cos(agent.yaw - yawPrev))) / DT;
        yawPrev = agent.yaw;
        if (agent.speed > 0.4 && yawRate < 0.3) {
          // a foot that is down now and was down a frame ago should not have moved in the world (the body is not turning)
          const down = [pose.footL < 0.005, pose.footR < 0.005];
          for (let k = 0; k < 2; k++) {
            if (!down[k]) {
              prevFoot[k] = null;
              continue;
            }
            agent.rig.footWorld(k, fw);
            const now = new THREE.Vector2(fw.x, fw.z);
            const before = prevFoot[k];
            if (before) {
              out.plantedDriftMax = Math.max(out.plantedDriftMax, now.distanceTo(before));
              out.plantedFrames++;
              drifts++;
            }
            prevFoot[k] = now;
          }
          out.bodyStepMean += Math.hypot(agent.pos.x - bodyPrev.x, agent.pos.z - bodyPrev.y);
          steps++;
        } else prevFoot[0] = prevFoot[1] = null;
        bodyPrev.set(agent.pos.x, agent.pos.z);
        if (frame % frameEvery === 0 && out.shots.length < 24) out.shots.push({ name: `t=${t.toFixed(2)}s v=${agent.speed.toFixed(2)}`, url: vp.captureSized(sw, sh) });
        frame++;
        if (agent.speed > 0.05) moved = true;
        restSince = moved && agent.speed < 0.01 ? restSince + DT : 0;
        if (restSince > (opts.settleSeconds ?? 0.9)) break;
      }
      out.bodyStepMean = steps ? out.bodyStepMean / steps : 0;
      out.note = `run of ${best.n} cells on row z=${best.z.toFixed(2)}, ${out.shots.length} frames every ${every}s; ${drifts} planted-foot frames`;
    } finally {
      agent.paused = saved.paused;
      agent.stop();
      agent.speed = 0;
      agent.pos.copy(saved.pos);
      agent.yaw = saved.yaw;
      w.playerTarget = saved.target;
      w.camera.fov = saved.fov;
      w.camera.updateProjectionMatrix();
      w.cameraMode = saved.mode;
      vp.applyPreset(w.content.environment.camera.default);
    }
    return out;
  });
}

export interface LeafSequence {
  shots: Shot[];
  /** Did the creature notice a leaf that landed beside it (within `attempts` leaves)? */
  noticed: boolean;
  attempts: number;
  /** Seconds after the drop: when the leaf reached the ground, when the reaction began, when the body faced the leaf, when it was beside it, when it sniffed */
  landedAt: number;
  reactedAt: number;
  facedAt: number;
  arrivedAt: number;
  sniffedAt: number;
  /** How far the creature walked to the leaf (u) */
  walked: number;
  note: string;
}

/**
 * Cause and effect on the real runtime: a leaf is let go beside the creature, lands, and the creature notices
 * (turns to look, wonders, walks over, sniffs). Plays the real agent, brain, perception and animator, on open meadow
 * near the middle of the diorama, from a 3/4 view. Retries with another leaf if the creature did not notice this one
 * (noticing is a chance, by design) and keeps the frames of the first attempt that did. Leaves the Studio as it was.
 */
export function leafNoticeStrip(vp: Viewport, opts: { size?: [number, number]; every?: number; hour?: number; maxAttempts?: number } = {}): LeafSequence | null {
  const w = vp.world;
  const agent = w.agents[0];
  if (!agent) return null;
  const [sw, sh] = opts.size ?? [340, 255];
  const every = opts.every ?? 0.5;
  const DT = 1 / 60;
  return withState(vp, () => {
    // open meadow: the walkable cell whose nearest prop is farthest away, among the cells near the middle of the scene
    const props = w.props.map((p) => p.slot.pos);
    const cells = [...w.nav.cells.values()].filter((c) => c.walkable);
    if (!cells.length) return null;
    const mid = new THREE.Vector3();
    for (const c of cells) mid.add(new THREE.Vector3(c.x, c.y, c.z));
    mid.multiplyScalar(1 / cells.length);
    let spot = cells[0];
    let bestScore = -Infinity;
    const zs = cells.map((c) => c.z);
    const zFront = Math.max(...zs); // the row nearest the camera: its tile edge would hide the ground behind it
    for (const c of cells) {
      const nearest = props.reduce((m, p) => Math.min(m, Math.hypot(p[0] - c.x, p[2] - c.z)), 9);
      const score = Math.min(nearest, 1.6) * 3 - Math.hypot(c.x - mid.x, c.z - mid.z) * 0.4 - (zFront - c.z < 0.5 ? 2 : 0);
      if (score > bestScore) {
        bestScore = score;
        spot = c;
      }
    }
    const brain = agent.brain;
    const running = (): { kind: string } | null => brain.current; // read fresh each frame (the assignment below would narrow it to null)
    const saved = { pos: agent.pos.clone(), yaw: agent.yaw, paused: agent.paused, curiosity: brain.needs.curiosity, target: w.playerTarget?.clone() ?? null, mode: w.cameraMode, fov: w.camera.fov };
    const out: LeafSequence = { shots: [], noticed: false, attempts: 0, landedAt: -1, reactedAt: -1, facedAt: -1, arrivedAt: -1, sniffedAt: -1, walked: 0, note: '' };
    try {
      settle(vp, opts.hour ?? HOURS.day, 0.6);
      agent.paused = false;
      brain.needs.curiosity = 1; // a curious creature, so the demonstration does not hinge on a low roll
      const fov = 30;
      const aspect = sw / sh;
      w.cameraMode = 'external';
      w.camera.fov = fov;
      w.camera.updateProjectionMatrix();
      const dist = 3.1 / (2 * Math.tan((fov * Math.PI) / 360) * aspect) + 0.8;
      // the creature faces the camera (+z); the leaf comes down to its right on the screen (+x), close enough to be noticed
      const leafAt = new THREE.Vector3(spot.x + 0.55, spot.y, spot.z + 0.15);
      for (let attempt = 1; attempt <= (opts.maxAttempts ?? 8); attempt++) {
        out.attempts = attempt;
        const shots: Shot[] = [];
        agent.stop();
        agent.speed = 0;
        agent.pos.set(spot.x, spot.y, spot.z);
        agent.yaw = 0;
        brain.current = null;
        brain.sleeping = false;
        brain.reactionCooldowns.clear();
        brain.holdOff(120);
        agent.anim.setBase('idle');
        const cx = spot.x + 0.3, cz = spot.z;
        w.camera.position.set(cx + dist * 0.18, spot.y + dist * 0.5, cz + dist * 0.86);
        w.camera.lookAt(cx, spot.y + 0.12, cz);
        vp.controls.target.set(cx, spot.y + 0.12, cz);
        for (let i = 0; i < 60; i++) w.update(DT); // a second of standing, breathing
        const noticed0 = w.causal.noticed, landed0 = w.causal.landed;
        w.dropLeaf(leafAt.x, leafAt.z, { height: 0.55, color: 'leaf_autumn_a' }); // an autumn colour: it reads against the grass
        let landed = -1, reacted = -1, faced = -1, arrived = -1, sniffed = -1, walkedFrom: THREE.Vector3 | null = null, walked = 0;
        const frameEvery = Math.max(1, Math.round(every / DT));
        for (let i = 0; i < 60 * 11; i++) {
          w.update(DT);
          const t = (i + 1) * DT;
          if (landed < 0 && w.causal.landed > landed0) landed = t;
          const r = running()?.kind === 'reaction' ? running() : null;
          if (reacted < 0 && r) reacted = t;
          if (r && faced < 0) {
            const want = Math.atan2(agent.stimulus.x - agent.pos.x, agent.stimulus.z - agent.pos.z);
            if (Math.abs(Math.atan2(Math.sin(want - agent.yaw), Math.cos(want - agent.yaw))) < 0.25) faced = t;
          }
          if (r && agent.speed > 0.1 && !walkedFrom) walkedFrom = agent.pos.clone();
          if (walkedFrom) walked = Math.max(walked, agent.pos.distanceTo(walkedFrom));
          if (r && walkedFrom && arrived < 0 && agent.speed < 0.02 && !agent.moving()) arrived = t;
          if (r && sniffed < 0 && agent.pose.lean > 10 && agent.speed < 0.05 && arrived > 0) sniffed = t;
          if (i % frameEvery === 0 && shots.length < 24) {
            const ndc = new THREE.Vector3(leafAt.x, leafAt.y + 0.03, leafAt.z).project(w.camera); // where the leaf comes down, ringed on the sheet
            shots.push({ name: `t=${t.toFixed(1)}s${landed >= 0 && t >= landed ? ' (landed)' : ''}${r ? ' noticed' : ''}`, url: vp.captureSized(sw, sh), mark: { x: (ndc.x + 1) / 2, y: (1 - ndc.y) / 2 } });
          }
          if (w.causal.noticed > noticed0 === false && landed >= 0 && t > landed + 1.2) break; // it landed and was not noticed
          if (reacted >= 0 && !r && t > reacted + 1) break; // the reaction is over
        }
        if (w.causal.noticed > noticed0) {
          out.noticed = true;
          out.shots = shots;
          out.landedAt = landed;
          out.reactedAt = reacted;
          out.facedAt = faced;
          out.arrivedAt = arrived;
          out.sniffedAt = sniffed;
          out.walked = walked;
          // a notice that only turned its head and did not walk is a valid sequence, but the walk-over is the better demonstration
          if (walked > 0.2 || attempt >= (opts.maxAttempts ?? 8)) break;
        }
      }
      out.note = `${out.attempts} ${out.attempts === 1 ? 'leaf' : 'leaves'} dropped; noticed ${out.noticed}; walked ${out.walked.toFixed(2)} u`;
    } finally {
      brain.current = null;
      brain.holdOff(0);
      brain.needs.curiosity = saved.curiosity;
      agent.paused = saved.paused;
      agent.stop();
      agent.speed = 0;
      agent.pos.copy(saved.pos);
      agent.yaw = saved.yaw;
      w.playerTarget = saved.target;
      w.camera.fov = saved.fov;
      w.camera.updateProjectionMatrix();
      w.cameraMode = saved.mode;
      vp.applyPreset(w.content.environment.camera.default);
    }
    return out;
  });
}

/** Lay shots out in a captioned grid (one image to read, compare and attach to a candidate). */
export async function contactSheet(shots: Shot[], opts: { cols: number; cell: [number, number]; bg?: string }): Promise<string> {
  const [cw, ch] = opts.cell;
  const pad = 8, cap = 20;
  const rows = Math.ceil(shots.length / opts.cols);
  const cv = document.createElement('canvas');
  cv.width = opts.cols * (cw + pad) + pad;
  cv.height = rows * (ch + cap + pad) + pad;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = opts.bg ?? '#2b2433';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.font = '600 13px system-ui, sans-serif';
  for (let i = 0; i < shots.length; i++) {
    const img = new Image();
    img.src = shots[i].url;
    await img.decode();
    const x = pad + (i % opts.cols) * (cw + pad), y = pad + Math.floor(i / opts.cols) * (ch + cap + pad);
    ctx.drawImage(img, x, y + cap, cw, ch);
    ctx.fillStyle = '#f2ecff';
    ctx.fillText(shots[i].name, x + 2, y + 14);
    const mk = shots[i].mark;
    if (mk) {
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + mk.x * cw, y + cap + mk.y * ch, 13, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  return cv.toDataURL('image/png');
}

/**
 * Artifact probe: the same creature close-up as the final frame and as the AO pass's own buffers, with the night
 * halo forced on. A clean render shows NO solid wall in the normal buffer and an identical final frame with the
 * halo on and off (this is the regression image for the "square glass-like artifact" defect, see Technique `ao-gbuffer-filter`).
 */
export function aoProbeShots(vp: Viewport, size: [number, number] = [560, 420]): Shot[] {
  const w = vp.world;
  const rig = w.agents[0]?.rig;
  if (!rig) return [];
  const update = w.update;
  const hadAo = w.setAoDebug('off');
  return withState(vp, () => {
    vp.setLineup(false);
    vp.setFraming('creature');
    settle(vp, HOURS.day, 1);
    w.update = () => undefined; // freeze the world so every frame of the probe is the same moment
    const shots: Shot[] = [];
    const prev = { visible: rig.halo.visible, opacity: rig.haloMat.uniforms.uOpacity.value as number, size: rig.haloMat.uniforms.uSize.value as number };
    const shoot = (name: string, halo: boolean, mode: 'off' | 'normal' | 'ao') => {
      rig.halo.visible = halo;
      if (halo) {
        rig.haloMat.uniforms.uOpacity.value = 0.54;
        rig.haloMat.uniforms.uSize.value = 0.32;
      }
      w.setAoDebug(mode);
      shots.push({ name, url: vp.captureSized(size[0], size[1]) });
    };
    shoot('A final · halo off', false, 'off');
    shoot('B final · halo on', true, 'off');
    if (hadAo) {
      shoot('C AO normal buffer · halo on', true, 'normal');
      shoot('D AO normal buffer · halo off', false, 'normal');
      shoot('E AO term · halo on', true, 'ao');
      shoot('F AO term · halo off', false, 'ao');
    }
    w.setAoDebug('off');
    rig.halo.visible = prev.visible;
    rig.haloMat.uniforms.uOpacity.value = prev.opacity;
    rig.haloMat.uniforms.uSize.value = prev.size;
    w.update = update;
    return shots;
  });
}

/** The same tree slot in every variant (green / autumn / sakura) with an identical camera. */
export function treeVariantShots(vp: Viewport, store: Store, objectId = 'tree_round'): { shots: Shot[]; notes: string; ok: boolean } {
  const w = vp.world;
  const base = store.content;
  const obj = base.objects.objects[objectId];
  const slot = w.props.find((p) => p.objectId === objectId);
  if (!obj || !slot) return { shots: [], notes: `no placed ${objectId}`, ok: false };
  const { tileId, slotId } = slot;
  const swap = variantSwapTest(base, objectId);
  const shots: Shot[] = [];
  const mobile = [w.agentGroup, w.ambient.group, w.emotes.group];
  withState(vp, () => {
    for (const variant of Object.keys(obj.variants)) {
      const c = structuredClone(base) as Content;
      c.scene.tiles.find((t) => t.id === tileId)!.slots[slotId].variant = variant;
      w.setContent(c, ['scene']);
      // wanderers and butterflies would differ between frames: keep every shot of the set identical
      for (const g of mobile) g.visible = false;
      const mine = w.props.find((p) => p.tileId === tileId && p.slotId === slotId)!;

      // 1) in the scene: the default hero camera, same slot, same light
      vp.applyPreset(base.environment.camera.default);
      settle(vp, HOURS.day, 0.6);
      for (const g of mobile) g.visible = false;
      shots.push({ name: `${objectId}-${variant}-in-scene`, url: vp.captureSized(SHOT_W, SHOT_H) });

      // 2) close-up: neighbouring props hidden so nothing stands in front of the tree
      const others = w.props.filter((p) => p !== mine);
      for (const p of others) p.group.visible = false;
      vp.takeCamera();
      const target = mine.group.position.clone().setY(mine.group.position.y + obj.height * 0.5);
      const yaw = THREE.MathUtils.degToRad(34), pitch = THREE.MathUtils.degToRad(14);
      const dist = obj.height * 2.9;
      w.cameraMode = 'external';
      vp.controls.target.copy(target);
      w.camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target);
      vp.controls.update();
      settle(vp, HOURS.day, 0.3);
      for (const g of mobile) g.visible = false;
      shots.push({ name: `${objectId}-${variant}-close`, url: vp.captureSized(SHOT_W, SHOT_H) });
      for (const p of others) p.group.visible = true;
    }
    for (const g of mobile) g.visible = true;
    w.setContent(base, ['scene']);
    vp.applyPreset(base.environment.camera.default);
  });
  const notes = `Same slot ${tileId}.${slotId}, identical camera. Swap test over ${swap.instances} placed instance(s): ${swap.ok ? 'navigation, POIs and anchors identical for every variant' : 'NAVIGATION CHANGED'}. ${swap.detail.join('; ')}`;
  return { shots, notes, ok: swap.ok };
}

/**
 * Find a different but fully valid arrangement of the same tiles: swap two tiles (all seams must still match,
 * navigation must stay one connected island with every POI reachable) and rotate a plain meadow tile.
 */
export function findRearrangement(c: Content): { scene: Content['scene']; description: string } | null {
  const tiles = c.scene.tiles;
  const baseStats = validateContent(c).stats;
  const ok = (scene: Content['scene']): boolean => {
    const copy = { ...c, scene } as Content;
    const rep = validateContent(copy);
    if (rep.issues.some((i) => i.severity === 'error')) return false;
    const { tiles: rt, byCoord } = resolveTiles(copy);
    if (checkConnections(copy, rt, byCoord).some((r) => !r.ok)) return false;
    return rep.stats.navComponents === 1 && rep.stats.reachablePois === baseStats.reachablePois;
  };
  let best: { scene: Content['scene']; description: string; score: number } | null = null;
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) {
      const s = structuredClone(c.scene);
      const a = s.tiles[i], b = s.tiles[j];
      [a.x, b.x] = [b.x, a.x];
      [a.z, b.z] = [b.z, a.z];
      if (!ok(s)) continue;
      const score = Math.abs(tiles[i].x - tiles[j].x) + Math.abs(tiles[i].z - tiles[j].z);
      if (!best || score > best.score) best = { scene: s, description: `swapped ${a.id} and ${b.id}`, score };
    }
  }
  if (!best) return null;
  // also rotate a plain tile (all-ground edges rotate freely) to show rotation support
  for (const t of best.scene.tiles) {
    const s = structuredClone(best.scene);
    const tt = s.tiles.find((x) => x.id === t.id)!;
    tt.rot = (tt.rot + 1) % 4;
    if (ok(s) && JSON.stringify(s.tiles.map((x) => x.rot)) !== JSON.stringify(best.scene.tiles.map((x) => x.rot))) {
      best = { scene: s, description: `${best.description}; rotated ${t.id} a quarter turn`, score: best.score };
      break;
    }
  }
  return { scene: best.scene, description: best.description };
}

/** Render the rearranged layout (hero + top + validation overlay) without touching the store. */
export function layoutShots(vp: Viewport, store: Store, scene: Content['scene']): Shot[] {
  const w = vp.world;
  const base = store.content;
  const shots: Shot[] = [];
  withState(vp, () => {
    w.setContent({ ...base, scene }, ['scene']);
    shots.push(sceneShot(vp, 'rearranged-hero', HOURS.day));
    vp.applyPreset(base.environment.camera.presets.top ? 'top' : base.environment.camera.default);
    settle(vp, HOURS.day, 0.6);
    vp.setOverlay('nav', true);
    shots.push({ name: 'rearranged-validation-overlay', url: vp.captureSized(SHOT_W, SHOT_H, { tools: true }) });
    vp.setOverlay('nav', false);
    w.setContent(base, ['scene']);
    vp.applyPreset(base.environment.camera.default);
  });
  return shots;
}
