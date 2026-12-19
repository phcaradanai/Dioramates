import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import type { CreatureRig } from './creatureRig.ts';

// Native GLB templates share materials. Bind the controls per renderer, once per program,
// so two worlds previewing the same variant never inherit each other's treatment.
const styles = new WeakMap<THREE.WebGLRenderer, ToyStyle>();
const patched = new WeakSet<THREE.Material>();
export class ToyStyle {
  readonly ink = { value: new THREE.Color() };
  readonly profile = { value: new THREE.Vector3() };

  configure(renderer: THREE.WebGLRenderer, toy: Content['environment']['toy']): void {
    styles.set(renderer, this);
    this.ink.value.set(toy?.ink ?? '#000000');
    this.profile.value.set(toy?.edge ?? 1, toy?.strength ?? 0, toy?.shade ?? 0);
  }

  attach(rig: CreatureRig): void {
    const patch = () => {
      for (const mesh of rig.pickables) {
        for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (!(mat instanceof THREE.MeshStandardMaterial) || patched.has(mat)) continue;
          patched.add(mat);
          const prior = mat.onBeforeCompile.bind(mat);
          const key = mat.customProgramCacheKey();
          mat.customProgramCacheKey = () => key + '-toy-edge-1';
          mat.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) => {
            prior(shader, renderer);
            const style = styles.get(renderer);
            if (!style) return;
            shader.uniforms.uToyInk = style.ink;
            shader.uniforms.uToyProfile = style.profile;
            shader.fragmentShader = 'uniform vec3 uToyInk, uToyProfile;\n' + shader.fragmentShader.replace(
              '#include <opaque_fragment>',
              `// Inside contour only. Preserve silhouette, cutouts, transmission and depth.
              float facing = abs(dot(normal, isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition)));
              float edge = 1. - smoothstep(0., uToyProfile.x, facing);
              float band = smoothstep(-.22, .28, normal.y);
              outgoingLight *= 1. + uToyProfile.z * (band - .42);
              outgoingLight = mix(outgoingLight, min(outgoingLight, uToyInk + diffuseColor.rgb * .08), edge * uToyProfile.y);
              #include <opaque_fragment>`,
            );
          };
          mat.needsUpdate = true;
        }
      }
    };
    if ('ready' in rig && rig.ready instanceof Promise) void rig.ready.then(patch, () => {});
    else patch();
  }
}
