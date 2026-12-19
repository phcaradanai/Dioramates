import RAPIER from '@dimforge/rapier3d-compat';

export const PHYSICS_DT = 1 / 60;

/**
 * A character walks against the world, never against another character: two kinematic capsules in contact made each
 * other stall every second tick (a twitch, and a drag along each other). Friends part by the soft bounce of
 * `crowd` (world.crowdStep) instead, which springs them apart and lets them pass without sticking.
 */
const SOLID_ONLY = RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC;
export const CHARACTER_SKIN = 0.02;
/** Horizontal reach (m) used to let the controller's autostep trigger at slow walking speeds. */
const STEP_PROBE = 0.06;
let ready: Promise<void> | undefined;
export const initPhysics = (): Promise<void> => (ready ??= RAPIER.init());

export interface CapsuleSettings {
  radius: number;
  height: number;
  gravity: number;
  maxStep: number;
}

/** The toolchain fixture and both game hosts use this same fixed-step controller. Position is at the feet. */
export class PhysicsCharacter {
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly world: RAPIER.World;
  readonly config: CapsuleSettings;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly offset: number;
  private readonly desired = { x: 0, y: 0, z: 0 };
  private readonly isBoundary: (collider: RAPIER.Collider) => boolean;
  private readonly probe = { x: 0, y: 0, z: 0 };
  private readonly witness = new RAPIER.CharacterCollision();
  private readonly queryShape: RAPIER.Capsule;
  private readonly identity = { x: 0, y: 0, z: 0, w: 1 };
  private readonly snapDistance: number;
  /** True from an accepted jump() until genuine support is touched again; walking assists are suspended meanwhile. */
  private jumping = false;
  readonly feet = { x: 0, y: 0, z: 0 };
  readonly velocity = { x: 0, y: 0, z: 0 };
  vy = 0;
  grounded = false;
  landingSpeed = 0;
  wall: RAPIER.CharacterCollision | null = null;

  constructor(
    world: RAPIER.World, config: CapsuleSettings, x: number, y: number, z: number,
    isBoundary: (collider: RAPIER.Collider) => boolean = () => false,
  ) {
    this.isBoundary = isBoundary;
    this.world = world;
    this.config = config;
    // A body shorter than its own diameter (puddlim, grubbin) gets a sphere as tall as the body, never a negative segment:
    // Rapier mirrors a negative half-height, which lifts the capsule bottom below its authored height and the body off the ground.
    const radius = Math.min(config.radius, config.height / 2);
    const halfSegment = config.height / 2 - radius;
    this.offset = config.height / 2 + CHARACTER_SKIN;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(halfSegment, radius), this.body);
    this.queryShape = new RAPIER.Capsule(halfSegment, radius);
    this.snapDistance = Math.max(CHARACTER_SKIN, config.maxStep + 0.05);
    this.controller = world.createCharacterController(CHARACTER_SKIN);
    // Tolerance allows a step of exactly the authored level height despite the controller's skin.
    if (config.maxStep > 0) this.controller.enableAutostep(config.maxStep + 0.01, 0.05, false);
    // Keep descending steps smooth; without support this still integrates gravity, not nav height.
    this.controller.enableSnapToGround(this.snapDistance);
    this.controller.setMaxSlopeClimbAngle(Math.PI / 4);
    this.controller.setMinSlopeSlideAngle(Math.PI / 4);
    this.reset(x, y, z);
  }

  /**
   * Launch upward at `speed` m/s. Only a finite positive speed from real support is accepted, and never while a
   * previous jump is still in flight. Gravity and the shape casts stay authoritative: only the walking assists
   * (autostep, snap-to-ground) are suspended until the capsule genuinely touches support again, so they cannot
   * invent a takeoff, apex or ledge landing.
   */
  jump(speed: number): boolean {
    if (!(Number.isFinite(speed) && speed > 0) || !this.grounded || this.jumping) return false;
    this.jumping = true;
    this.suspendAssists();
    this.vy = speed;
    this.grounded = false;
    return true;
  }

  private suspendAssists(): void {
    this.controller.disableSnapToGround();
    this.controller.disableAutostep();
  }

  private restoreAssists(): void {
    if (this.config.maxStep > 0) this.controller.enableAutostep(this.config.maxStep + 0.01, 0.05, false);
    this.controller.enableSnapToGround(this.snapDistance);
  }

  reset(x: number, y: number, z: number): void {
    if (this.jumping) {
      this.jumping = false;
      this.restoreAssists();
    }
    this.feet.x = x;
    this.feet.y = y + 0.001; // a non-zero first cast, rather than starting exactly at skin contact
    this.feet.z = z;
    this.vy = 0;
    this.grounded = false;
    this.landingSpeed = 0;
    this.wall = null;
    this.velocity.x = this.velocity.y = this.velocity.z = 0;
    this.body.setTranslation({ x, y: this.feet.y + this.offset, z }, false);
    // Studio teleports and layout rebinds can be followed by a cast before the next world step.
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  /** Call only on edits: find a new static volume intersecting the current capsule rather than snapping to the grid. */
  intersectsStatic(): boolean {
    return this.world.intersectionWithShape(this.body.translation(), this.identity, this.queryShape, RAPIER.QueryFilterFlags.ONLY_FIXED) !== null;
  }

  advance(dx: number, dz: number, filter?: (collider: RAPIER.Collider) => boolean): void {
    this.desired.x = dx;
    this.vy -= this.config.gravity * PHYSICS_DT;
    this.desired.y = this.vy * PHYSICS_DT;
    this.desired.z = dz;
    const wasGrounded = this.grounded;
    this.controller.computeColliderMovement(this.collider, this.desired, SOLID_ONLY, undefined, filter);
    let move = this.controller.computedMovement();
    // Rapier only autosteps when translation is left over after reaching the obstacle's skin. A creature
    // walking slower than ~1.2 m/s covers less than the skin per tick, so it stalled at every ledge. Probe a
    // longer reach; keep it only if it climbed the ledge, otherwise recompute the real, unchanged movement.
    const reach = Math.hypot(dx, dz);
    if (wasGrounded && reach > 0 && reach < STEP_PROBE && Math.hypot(move.x, move.z) < reach * 0.5) {
      const k = STEP_PROBE / reach;
      this.probe.x = dx * k;
      this.probe.y = this.desired.y;
      this.probe.z = dz * k;
      this.controller.computeColliderMovement(this.collider, this.probe, SOLID_ONLY, undefined, filter);
      const m = this.controller.computedMovement();
      if (m.y > 0.01 && !this.touchesBoundary()) move = m;
      else {
        this.controller.computeColliderMovement(this.collider, this.desired, SOLID_ONLY, undefined, filter);
        move = this.controller.computedMovement();
      }
    }
    // A fast descent over a seam can miss the lower tile on a grazing cast.
    // Recheck the proposed capsule against fixed geometry before committing the landing.
    let landed = false;
    if (move.y < -CHARACTER_SKIN) {
      const end = this.probe;
      end.x = this.feet.x + move.x;
      end.z = this.feet.z + move.z;
      end.y = this.feet.y + this.offset + move.y;
      const blocked = () => this.world.intersectionWithShape(end, this.identity, this.queryShape,
        RAPIER.QueryFilterFlags.ONLY_FIXED, undefined, undefined, undefined, filter) !== null;
      if (blocked()) {
        end.y -= move.y;
        if (blocked()) {
          move.x = move.y = move.z = 0;
        } else {
          let clear = 0, hit = move.y;
          while (clear - hit > CHARACTER_SKIN / 16) {
            const mid = (clear + hit) / 2;
            end.y = this.feet.y + this.offset + mid;
            if (blocked()) hit = mid;
            else clear = mid;
          }
          move.y = Math.min(0, clear + CHARACTER_SKIN);
          landed = true;
        }
      }
    }
    // While rising, contact within the skin (the takeoff tick) is not support; only a descending capsule lands.
    this.grounded = (landed || this.controller.computedGrounded()) && !(this.jumping && this.vy > 0);
    this.landingSpeed = this.grounded && !wasGrounded ? -this.vy : 0;
    if (this.grounded) {
      this.vy = 0;
      if (this.jumping) {
        this.jumping = false;
        this.restoreAssists();
      }
    } else if (this.vy > 0 && move.y < this.desired.y - 1e-4) {
      this.vy = 0; // blocked from above: the ceiling absorbs the upward component, gravity takes over
    }
    this.feet.x += move.x;
    this.feet.y += move.y;
    this.feet.z += move.z;
    this.velocity.x = move.x / PHYSICS_DT;
    this.velocity.y = move.y / PHYSICS_DT;
    this.velocity.z = move.z / PHYSICS_DT;
    this.wall = null;
    if (dx || dz) {
      for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
        const hit = this.controller.computedCollision(i, this.witness);
        if (hit && dx * hit.normal1.x + dz * hit.normal1.z < 0 && Math.abs(hit.normal1.y) < 0.65) {
          this.wall = hit;
          break;
        }
      }
    }
    this.body.setNextKinematicTranslation({ x: this.feet.x, y: this.feet.y + this.offset, z: this.feet.z });
  }

  /** A policy wall (waterline, cliff) is a fence, never a ledge: a probe that touches one is discarded. */
  private touchesBoundary(): boolean {
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const hit = this.controller.computedCollision(i, this.witness);
      if (hit?.collider && this.isBoundary(hit.collider)) return true;
    }
    return false;
  }

  dispose(): void {
    this.world.removeCharacterController(this.controller);
    this.world.removeRigidBody(this.body);
  }
}
