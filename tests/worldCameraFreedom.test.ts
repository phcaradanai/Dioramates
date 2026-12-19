import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WorldCameraController, cameraConfigFromContent } from '../src/world/worldCamera.ts';
import { loadContent } from './helpers.ts';

/** BL-0038: the player's camera freedom (zoom, pan, follow, resume my view, fit, reset) on the single World Camera. */
function makeCamera() {
  const c = loadContent();
  const wc = new WorldCameraController(cameraConfigFromContent(c.environment.camera.world));
  wc.setSize(460, 430, 1);
  const pts = [[-3, 0, -3], [3, 0, -3], [3, 1, 3], [-3, 1, 3]].map(([x, y, z]) => ({ x, y, z }));
  const bounds = { minX: -3, maxX: 3, minZ: -3, maxZ: 3 };
  wc.setWorld({
    bounds: new THREE.Box3(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 1, 3)),
    fitPoints: pts,
    habitats: [{ id: 'h', label: 'H', bounds, fitPoints: pts }],
    chunks: [{ id: 'c', bounds: new THREE.Box3(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 1, 3)) }],
    defaultHabitatId: 'h',
  } as never);
  const creature = new THREE.Vector3(1.5, 0, 1);
  wc.setFollowResolver(() => creature);
  wc.snap();
  return { wc, creature };
}

describe('World Camera freedom (BL-0038)', () => {
  it('zooms continuously between the close and the maximum height and never past either', () => {
    const { wc } = makeCamera();
    for (let i = 0; i < 80; i++) wc.zoomBy(0.8);
    expect(wc.desiredViewHeight).toBeCloseTo(wc.minHeight, 6);
    for (let i = 0; i < 80; i++) wc.zoomBy(1.25);
    expect(wc.desiredViewHeight).toBeCloseTo(wc.maxHeight, 6);
    wc.zoomBy(0.9);
    expect(wc.desiredViewHeight).toBeLessThan(wc.maxHeight);
  });

  it('follow remembers the manual view; resume hands back exactly that target and zoom', () => {
    const { wc } = makeCamera();
    wc.panByPixels(40, -25);
    wc.zoomBy(0.7);
    const manual = wc.saveState();
    expect(wc.canResumeManualView).toBe(false);
    expect(wc.focusCreature('a', true)).toBe(true);
    expect(wc.followId).toBe('a');
    expect(wc.canResumeManualView).toBe(true);
    wc.resumeManualView();
    expect(wc.followId).toBeNull();
    expect(wc.saveState()).toEqual(manual);
    expect(wc.canResumeManualView).toBe(false);
  });

  it('stop then follow again without moving keeps the view from before the first follow; moving the free camera makes the new view mine', () => {
    const { wc } = makeCamera();
    wc.zoomBy(0.9);
    const original = wc.saveState();
    wc.focusCreature('a', true);
    wc.stopFollow();
    wc.focusCreature('a', true);
    wc.resumeManualView();
    expect(wc.saveState()).toEqual(original);
    // now the player moves the free camera, then follows again: the moved view is the one remembered
    wc.focusCreature('a', true);
    wc.stopFollow();
    wc.panByPixels(30, 10);
    const moved = wc.saveState();
    wc.focusCreature('a', true);
    wc.resumeManualView();
    expect(wc.saveState()).toEqual(moved);
  });

  it('retargeting between followed creatures keeps the original manual view, not a followed one', () => {
    const { wc } = makeCamera();
    wc.zoomBy(0.8);
    const manual = wc.saveState();
    wc.focusCreature('a', true);
    wc.focusCreature('b', true);
    wc.resumeManualView();
    expect(wc.saveState()).toEqual(manual);
  });

  it('zoom keeps working while following, and stopFollow leaves the view where it is', () => {
    const { wc } = makeCamera();
    wc.focusCreature('a', true);
    const h = wc.desiredViewHeight;
    wc.zoomBy(1.25);
    expect(wc.desiredViewHeight).toBeGreaterThan(h);
    expect(wc.followId).toBe('a');
    const state = wc.saveState();
    wc.stopFollow();
    expect(wc.followId).toBeNull();
    expect(wc.saveState()).toEqual(state);
  });

  it('manual panning releases follow without erasing the remembered view', () => {
    const { wc } = makeCamera();
    wc.focusCreature('a', true);
    wc.panByPixels(30, 0);
    expect(wc.followId).toBeNull();
    expect(wc.canResumeManualView).toBe(true);
  });

  it('fit world and reset are always available and persisted state round-trips', () => {
    const { wc } = makeCamera();
    wc.zoomBy(0.75);
    wc.focusWorld();
    wc.reset();
    const s = wc.saveState();
    const other = makeCamera().wc;
    expect(other.restoreState(s, true)).toBe(true);
    expect(other.saveState()).toEqual(s);
  });
});
