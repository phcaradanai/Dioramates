/**
 * The public surface of a creature rig: what the agent, the world, the Studio and the capture tools use of a body.
 * Two implementations: CurletRig (procedural, src/render/creature.ts) and FamilyRig (frozen GLB families,
 * src/render/familyRig.ts). Build one through createCreatureRig() (src/render/creatureFactory.ts).
 */
import type * as THREE from 'three';
import type { CreatureDefT } from '../core/schema.ts';
import type { Pose } from '../core/anim.ts';
import type { CreatureMaterials } from './materials.ts';
import type { CoatPattern } from './coatPattern.ts';

export interface CreatureRig {
  /** Ground anchor and yaw; scaled by the creature's world scale. Add this to the scene. */
  readonly root: THREE.Group;
  /** Lift and spin; the body hangs from it */
  readonly hop: THREE.Group;
  /** Squash and lean about the ground contact */
  readonly pivot: THREE.Group;
  /** Meshes a pointer hit counts as the creature */
  readonly pickables: THREE.Mesh[];
  /** Night glow quad (hidden when it has no light) and its material: uniforms uOpacity, uSize, uColor */
  readonly halo: THREE.Mesh;
  readonly haloMat: THREE.ShaderMaterial;
  /** Where the crown is in the world (updated by applyPose): the anchor for a bud, a lantern or a speech bubble */
  readonly budWorld: THREE.Vector3;
  /** A point above the head in the world (updated by applyPose) */
  readonly headWorld: THREE.Vector3;
  /** Standing height in metres, scale included */
  readonly worldHeight: number;
  def: CreatureDefT;
  mats: CreatureMaterials;
  /** Standing height in rig units (before the root scale) */
  readonly height: number;
  /**
   * Pose the rig from the Animator's channels. `reach` is each foot's offset along the walking direction in world
   * units; `dt` (seconds, default 1/60) drives the secondary motion of ears, tails and wings; the Curlet ignores it.
   */
  applyPose(pose: Pose, night: number, reach?: readonly number[], dt?: number): void;
  /** Where foot `i` (0 = the footL gait, 1 = footR) is in the world right now */
  footWorld(i: number, out: THREE.Vector3): THREE.Vector3;
  /** World-space bounds of everything solid in the current pose (call after applyPose) */
  solidBounds(out?: THREE.Box3): THREE.Box3;
  /** A point on the coat where snow rests (two 0..1 randoms pick it); false when the rig has no such surface */
  snowPoint(u: number, w: number, out: THREE.Vector3): boolean;
  /** Coat weather: wet 0..1, snow 0..1, face-mask strength 0..1, clock (s) */
  setWeather(wet: number, snow: number, face: number, time: number): void;
  /** Coat look: porosity, wet roughness floor, face-band padding (m) */
  setWeatherLook(porosity: number, glossFloor: number, facePad: number): void;
  setDef(def: CreatureDefT, mats: CreatureMaterials, pattern?: CoatPattern): void;
  dispose(): void;
}
