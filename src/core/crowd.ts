/**
 * Friends that walk into each other spring apart instead of passing through, dragging along or sticking (V01).
 * Pure: the world feeds it two bodies and applies the bounce velocities it returns; the agent fades them out.
 */
export interface CrowdConfig {
  /** personal space as a multiple of the two capsule radii */
  spacing: number;
  /** speed (m/s) a full overlap pushes them apart */
  push: number;
  /** how fast the bounce dies out (1/s) */
  decay: number;
  /** how much a resting or sleeping friend resists being pushed (0..1) */
  restResist: number;
}

export interface CrowdBody { x: number; z: number; radius: number; /** 0 awake .. 1 resting */ resting: number; }
export interface CrowdBounce { ax: number; az: number; bx: number; bz: number; }

/** Bounce velocity added to each of two bodies this tick (m/s), or null when they are not within personal space. */
export function crowdBounce(cfg: CrowdConfig, a: CrowdBody, b: CrowdBody, dt: number, seed = 0): CrowdBounce | null {
  const reach = (a.radius + b.radius) * cfg.spacing;
  const dx = a.x - b.x, dz = a.z - b.z;
  const d2 = dx * dx + dz * dz;
  if (d2 >= reach * reach) return null;
  const d = Math.sqrt(d2);
  const overlap = (reach - d) / reach;
  let ux: number, uz: number;
  if (d < 1e-4) { const ang = seed * 2.399; ux = Math.cos(ang); uz = Math.sin(ang); } // exactly stacked: part along a fixed direction
  else { ux = dx / d; uz = dz / d; } // 0 at the edge of personal space .. 1 fully stacked
  const speed = cfg.push * cfg.decay * overlap * dt * 2; // the impulse that settles to push x overlap m/s against the fade
  const wa = 1 - cfg.restResist * a.resting, wb = 1 - cfg.restResist * b.resting;
  const sum = wa + wb;
  if (sum <= 1e-6) return null;
  return { ax: ux * speed * (wa / sum), az: uz * speed * (wa / sum), bx: -ux * speed * (wb / sum), bz: -uz * speed * (wb / sum) };
}
