/**
 * Tile bodies and the seams between them (Milestone 02). The soil blocks are inset from the caps, so a camera
 * that looked along a seam saw the sky through the slit between them; buildSeams closes it.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { resolveTiles } from '../src/core/tiles.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { buildSeams } from '../src/render/terrain.ts';
import { loadContent, withTiles } from './helpers.ts';

const seamsOf = (c = loadContent()) => buildSeams(resolveTiles(c).tiles, c, new MaterialLibrary(c, createWorldUniforms()));

describe('buildSeams', () => {
  it('puts one joint between every pair of neighbouring tiles (12 for the 3x3 glade) and none elsewhere', () => {
    const mesh = seamsOf()!;
    expect(mesh).not.toBeNull();
    // each joint is a box: 24 vertices
    expect(mesh.geometry.attributes.position.count / 24).toBe(12);
  });

  it('closes the slit: the joints span the gap between the bodies from the base plane up to the body tops', () => {
    const c = loadContent();
    const std = c.standards.tile;
    const mesh = seamsOf(c)!;
    mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox!;
    expect(bb.min.y).toBeCloseTo(-std.baseDepth, 5);
    expect(bb.max.y).toBeLessThan(0.25); // never pokes out of the cap surface (the raised mound is 0.25 up)
    // the joint sits inside the board: it never sticks out past the outer skirt
    const half = std.size / 2;
    const tiles = resolveTiles(c).tiles;
    const xs = tiles.map((t) => t.origin[0]), zs = tiles.map((t) => t.origin[2]);
    expect(bb.min.x).toBeGreaterThan(Math.min(...xs) - half);
    expect(bb.max.x).toBeLessThan(Math.max(...xs) + half);
    expect(bb.min.z).toBeGreaterThan(Math.min(...zs) - half);
    expect(bb.max.z).toBeLessThan(Math.max(...zs) + half);
  });

  it('is wider than the clear gap between two bodies, so no sliver of background is left', () => {
    const c = loadContent();
    const std = c.standards.tile;
    const slit = std.size - (std.size - std.gap - std.bodyInset * 2);
    const mesh = seamsOf(withTiles([{}, { x: 1 }]))!;
    mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox!;
    expect(bb.max.x - bb.min.x).toBeGreaterThan(slit);
  });

  it('draws nothing for a single tile', () => {
    expect(seamsOf(withTiles([{}]))).toBeNull();
  });

  it('is one mesh and dark (a crevice, never lit like a surface)', () => {
    const mesh = seamsOf()!;
    expect(mesh).toBeInstanceOf(THREE.Mesh);
    const col = mesh.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < col.count; i += 7) expect(col.getX(i)).toBeLessThan(0.6);
  });
});
