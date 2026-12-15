import RAPIER from '@dimforge/rapier3d-compat';
import type { Content } from '../core/schema.ts';
import { physicalMotion, type PhysicalCollider, type PhysicalLayout } from '../core/physical.ts';
import { PHYSICS_DT, PhysicsCharacter, type CapsuleSettings } from './characterPhysics.ts';

export interface Support {
  y: number;
  surface: string;
  colliderId: string;
  terrain: boolean;
}

/** A static physical layout for one PocketWorld. Actors advance together before the broadphase steps. */
export class PhysicalWorld {
  readonly layout: PhysicalLayout;
  readonly config: CapsuleSettings;
  readonly fallLimit: number;
  private readonly world: RAPIER.World;
  private readonly byHandle = new Map<number, PhysicalCollider>();
  private readonly down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  private readonly isBoundary = (c: RAPIER.Collider) => this.byHandle.get(c.handle)?.kind === 'boundary';
  private readonly supporting = (c: RAPIER.Collider) => this.byHandle.get(c.handle)?.kind !== 'boundary';

  constructor(layout: PhysicalLayout, content: Content) {
    this.layout = layout;
    const tile = content.standards.tile;
    const motion = physicalMotion(content);
    this.config = { ...motion, maxStep: tile.levelHeight * tile.maxStepLevels };
    this.fallLimit = tile.minLevel * tile.levelHeight - tile.baseDepth - motion.height;
    this.world = new RAPIER.World({ x: 0, y: -motion.gravity, z: 0 });
    this.world.timestep = PHYSICS_DT;
    for (const collider of layout.colliders) {
      const desc = collider.shape === 'box'
        ? RAPIER.ColliderDesc.cuboid(collider.size[0] / 2, collider.size[1] / 2, collider.size[2] / 2)
        : RAPIER.ColliderDesc.cylinder(collider.height / 2, collider.radius);
      const yaw = collider.yaw / 2;
      const handle = this.world.createCollider(desc.setTranslation(...collider.center).setRotation({ x: 0, y: Math.sin(yaw), z: 0, w: Math.cos(yaw) })).handle;
      this.byHandle.set(handle, collider);
    }
    this.world.step(); // populate the broadphase before spawn validation and the first movement query
  }

  createCharacter(x: number, y: number, z: number, shape: Pick<CapsuleSettings, 'radius' | 'height'> = this.config): PhysicsCharacter {
    const config = shape === this.config ? this.config : { ...this.config, ...shape };
    return new PhysicsCharacter(this.world, config, x, y, z, this.isBoundary);
  }

  step(): void {
    this.world.step();
  }

  /** Support under an actual posed foot, not the nearest walkable cell. Policy walls never count as ground. */
  supportAt(x: number, y: number, z: number, depth: number): Support | undefined {
    const origin = this.down.origin;
    origin.x = x;
    origin.y = y;
    origin.z = z;
    const hit = this.world.castRayAndGetNormal(this.down, depth, false, RAPIER.QueryFilterFlags.ONLY_FIXED, undefined, undefined, undefined, this.supporting);
    if (!hit || hit.normal.y < 0.7) return undefined;
    const collider = this.byHandle.get(hit.collider.handle)!;
    const terrain = collider.kind === 'terrain';
    const surface = this.layout.sample(x, z);
    return { y: y - hit.timeOfImpact, surface: terrain ? surface?.id ?? 'terrain' : collider.surface ?? 'solid', colliderId: collider.id, terrain };
  }

  describe(collider: RAPIER.Collider | null): { surface: string; colliderId: string } {
    const def = collider && this.byHandle.get(collider.handle);
    return { surface: def?.surface ?? (def?.kind === 'boundary' ? 'boundary' : def?.kind === 'terrain' ? 'terrain' : 'solid'), colliderId: def?.id ?? 'creature' };
  }

  dispose(): void {
    this.world.free();
  }
}
