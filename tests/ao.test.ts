/**
 * Regression tests for the "square glass-like artifact through the creature" defect (Milestone 02, Technique
 * `ao-gbuffer-filter`): three's GTAOPass drew the camera-facing night halo (a 2×2 quad) and the clip-space sky
 * backdrop into its normal/depth G-buffer as solid world-space walls, so AO shaded the frame around invisible
 * rectangles. See src/render/ao.ts for the mechanism.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { PbGTAOPass, aoAudit, aoSkipReason, setAoRole } from '../src/render/ao.ts';
import { CurletRig } from '../src/render/creature.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { createBlobMaterial } from '../src/render/props.ts';
import { Sky } from '../src/render/sky.ts';
import { Scatter } from '../src/render/scatter.ts';
import { resolveTiles } from '../src/core/tiles.ts';
import { loadContent } from './helpers.ts';

const mesh = (m: THREE.Material | THREE.Material[]) => new THREE.Mesh(new THREE.BoxGeometry(), m);

describe('which meshes may enter the AO G-buffer', () => {
  it('lets solid standard materials in', () => {
    expect(aoSkipReason(mesh(new THREE.MeshStandardMaterial()))).toBeNull();
    expect(aoSkipReason(mesh(new THREE.MeshPhysicalMaterial()))).toBeNull();
    expect(aoSkipReason(new THREE.Group())).toBeNull();
  });

  it('keeps billboards, clip-space quads, transparent glows and non-depth-writers out', () => {
    expect(aoSkipReason(mesh(new THREE.ShaderMaterial()))).toMatch(/vertex shader/);
    expect(aoSkipReason(mesh(new THREE.RawShaderMaterial()))).toMatch(/vertex shader/);
    expect(aoSkipReason(mesh(new THREE.MeshStandardMaterial({ transparent: true })))).toMatch(/transparent/);
    expect(aoSkipReason(mesh(new THREE.MeshStandardMaterial({ depthWrite: false })))).toMatch(/depth/);
    expect(aoSkipReason(mesh([new THREE.MeshStandardMaterial(), new THREE.MeshBasicMaterial({ transparent: true })]))).not.toBeNull();
  });

  it('honours an explicit flag in either direction', () => {
    const glow = mesh(new THREE.MeshStandardMaterial());
    setAoRole(glow, 'skip');
    expect(aoSkipReason(glow)).toMatch(/flagged/);
    const trusted = mesh(new THREE.MeshStandardMaterial({ transparent: true }));
    setAoRole(trusted, 'caster');
    expect(aoSkipReason(trusted)).toBeNull();
  });
});

describe('the creature and the sky never leak phantom geometry into AO', () => {
  const c = loadContent();
  const lib = new MaterialLibrary(c, createWorldUniforms());
  const variant = c.creature.defaultVariant;
  const rig = new CurletRig(c.creature, lib.creature(c.creature.species, variant), createBlobMaterial(0.3, 0.5));
  const sky = new Sky();

  it('starts with the halo hidden, so a rig that was never posed cannot leak a quad', () => {
    expect(rig.halo.visible).toBe(false);
  });

  it('skips the halo, the contact-shadow blob and the sky backdrop, and keeps the body solid', () => {
    const scene = new THREE.Scene();
    scene.add(rig.root, sky.group);
    rig.halo.visible = true; // what applyPose does at night
    const audit = aoAudit(scene);
    const skipped = audit.skipped.map((s) => s.why).join(' | ');
    expect(skipped).toMatch(/flagged/); // halo + backdrop carry an explicit flag
    expect(audit.skipped.length).toBeGreaterThanOrEqual(3); // halo, blob, backdrop
    expect(audit.solid).toBeGreaterThanOrEqual(4); // body, belly/eyes parts, curl, bud, feet
    rig.halo.visible = false;
  });

  it('PbGTAOPass hides exactly the non-occluders during the G-buffer render and restores them afterwards', () => {
    const scene = new THREE.Scene();
    const solid = mesh(new THREE.MeshStandardMaterial());
    const glassy = mesh(new THREE.MeshStandardMaterial({ transparent: true }));
    const hiddenFromStart = mesh(new THREE.MeshStandardMaterial({ transparent: true }));
    hiddenFromStart.visible = false;
    const points = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
    const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial());
    scene.add(rig.root, sky.group, solid, glassy, hiddenFromStart, points, line);
    rig.halo.visible = true;

    const pass = new PbGTAOPass(scene, new THREE.PerspectiveCamera(), 64, 64);
    pass._overrideVisibility();
    expect(rig.halo.visible).toBe(false);
    expect(sky.backdrop.visible).toBe(false);
    expect(glassy.visible).toBe(false);
    expect(points.visible).toBe(false);
    expect(line.visible).toBe(false);
    expect(solid.visible).toBe(true);
    expect(rig.root.getObjectByName('body')?.visible ?? true).toBe(true);

    pass._restoreVisibility();
    expect(rig.halo.visible).toBe(true);
    expect(sky.backdrop.visible).toBe(true);
    expect(glassy.visible).toBe(true);
    expect(points.visible).toBe(true);
    expect(hiddenFromStart.visible).toBe(false); // something that was off stays off
    pass.dispose();
    rig.halo.visible = false;
  });
});

describe('ground scatter is not an AO occluder', () => {
  it('grass, flower and pebble instances stay out of the G-buffer: a third of the scene is not re-drawn for nothing', () => {
    const c = loadContent();
    const lib = new MaterialLibrary(c, createWorldUniforms());
    const scatter = new Scatter();
    scatter.build(c, resolveTiles(c).tiles, [], lib, c.scene.scatterDensity);
    const scene = new THREE.Scene();
    scene.add(scatter.group);
    const audit = aoAudit(scene);
    expect(scatter.counts.grass).toBeGreaterThan(100); // the real meadow, not an empty scene
    expect(audit.solid).toBe(0);
    expect(audit.skipped.length).toBeGreaterThanOrEqual(3); // grass, flower heads + stems, pebbles
    expect(audit.skipped.every((x) => /flagged/.test(x.why))).toBe(true);
  });
});

describe('the defect itself (why the fix exists)', () => {
  it('the stock GTAOPass leaves the billboard halo and the clip-space backdrop in its G-buffer', () => {
    const c = loadContent();
    const lib = new MaterialLibrary(c, createWorldUniforms());
    const rig = new CurletRig(c.creature, lib.creature(c.creature.species, c.creature.defaultVariant), createBlobMaterial(0.3, 0.5));
    const sky = new Sky();
    const scene = new THREE.Scene();
    scene.add(rig.root, sky.group);
    rig.halo.visible = true;
    const stock = new GTAOPass(scene, new THREE.PerspectiveCamera(), 64, 64) as unknown as { _overrideVisibility(): void; _restoreVisibility(): void; dispose(): void };
    stock._overrideVisibility();
    // still drawn with MeshNormalMaterial: a 2 × 2 wall through the creature and another at the world origin
    expect(rig.halo.visible).toBe(true);
    expect(sky.backdrop.visible).toBe(true);
    stock._restoreVisibility();
    stock.dispose();
  });
});

describe('the fix cannot be bypassed', () => {
  it('the stock GTAOPass still has the hooks PbGTAOPass overrides (guards a three upgrade)', () => {
    const proto = GTAOPass.prototype as unknown as Record<string, unknown>;
    expect(typeof proto._overrideVisibility).toBe('function');
    expect(typeof proto._restoreVisibility).toBe('function');
  });

  it('nothing in src/ constructs the stock GTAOPass', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.ts') && /new\s+GTAOPass\s*\(/.test(fs.readFileSync(p, 'utf8'))) offenders.push(p);
      }
    };
    walk(path.resolve(import.meta.dirname, '../src'));
    expect(offenders).toEqual([]);
  });
});
