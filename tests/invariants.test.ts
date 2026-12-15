import { describe, expect, it } from 'vitest';
import { navFingerprint, placedObjectIds, sameFingerprint, variantSwapTest } from '../src/core/invariants.ts';
import { fresh, loadContent } from './helpers.ts';

describe('variants are cosmetic (Bible 04, ADR 0005)', () => {
  const c = loadContent();

  it('keeps nav, POIs and anchors identical for every variant of every placed object', () => {
    const ids = placedObjectIds(c);
    expect(ids.length).toBeGreaterThan(5);
    let swaps = 0;
    for (const id of ids) {
      const r = variantSwapTest(c, id);
      expect(r.ok, `${id}: ${r.detail.join('; ')}`).toBe(true);
      expect(r.instances, id).toBeGreaterThan(0);
      swaps += r.variants.length;
    }
    expect(swaps).toBeGreaterThan(ids.length); // some objects really do have more than one variant
  });

  it('covers the green, autumn-maple and pink-sakura round trees', () => {
    const r = variantSwapTest(c, 'tree_round');
    expect(r.variants).toEqual(expect.arrayContaining(['green', 'autumn', 'sakura']));
    expect(r.ok).toBe(true);
  });

  it('only looks at what is placed, and never changes its input', () => {
    const before = JSON.stringify(c);
    const unplaced = Object.keys(c.objects.objects).find((id) => !placedObjectIds(c).includes(id));
    if (unplaced) expect(variantSwapTest(c, unplaced).instances).toBe(0);
    expect(variantSwapTest(c, 'no_such_object')).toMatchObject({ variants: [], instances: 0, ok: true });
    expect(JSON.stringify(c)).toBe(before);
  });
});

describe('the fingerprint that proves it', () => {
  const base = navFingerprint(loadContent());

  it('is the same for the same content', () => {
    expect(sameFingerprint(base, navFingerprint(fresh()))).toBe(true);
  });

  it('notices a larger solid collider (so a variant cannot silently grow its obstacles)', () => {
    const c = fresh();
    const collider = c.objects.objects.bush_round.collider!;
    if (collider.shape !== 'cylinder') throw new Error('Expected a cylindrical bush collider');
    collider.radius += 0.8;
    expect(sameFingerprint(base, navFingerprint(c))).toBe(false);
  });

  it('notices a moved anchor', () => {
    const c = fresh();
    const id = placedObjectIds(c).find((o) => c.objects.objects[o].anchors)!;
    const anchors = c.objects.objects[id].anchors!;
    anchors[Object.keys(anchors)[0]].pos[0] += 0.3;
    expect(navFingerprint(c).pois).not.toBe(base.pois);
  });

  it('notices a moved slot', () => {
    const c = fresh();
    const slot = Object.values(c.scene.tiles.find((t) => Object.keys(t.slots).length)!.slots)[0];
    slot.offset = [(slot.offset?.[0] ?? 0) + 0.25, slot.offset?.[1] ?? 0];
    expect(navFingerprint(c).anchors).not.toBe(base.anchors);
  });
});
