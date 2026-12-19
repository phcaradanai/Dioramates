import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { ROOT } from '../tools/content-io.ts';
import { objectHeight } from '../src/core/scale.ts';
import { ObjectDef } from '../src/core/schema.ts';
import { habitatPoolOfRarity } from '../src/core/collection.ts';
import { validateContent } from '../src/core/validate.ts';
import { loadContent } from './helpers.ts';
import { createImpostorMesh, lodAmount } from '../src/render/impostor.ts';
import { aoSkipReason } from '../src/render/ao.ts';
import { Mesh, MeshStandardMaterial } from 'three';

const c = loadContent();
const originalTreeIds = ['hybrid_tree_v1', 'hybrid_tree_v2', 'hybrid_tree_v3', 'hybrid_tree_v4'] as const;
/** The four original user-tree hybrid objects (ADR 0028/0030): source-faithful 3D defaults with lossless copies. */
const hybrids = originalTreeIds.map((id) => [id, c.objects.objects[id]!] as const);
/** Every object whose look is driven by a baked impostor recipe, including later habitat trees such as whisperwood_pine. */
const recipeTrees = Object.entries(c.objects.objects).filter(([, o]) => o.visual?.recipe);
const pub = (rel: string) => path.join(ROOT, 'public', rel);

async function sha256(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}


describe('hybrid 2.5D objects (ADR 0028)', () => {
  it('accepts mesh-only visuals, unassigned object variants, and descriptive habitat themes', () => {
    const base = structuredClone(c.objects.objects.hybrid_tree_v1);
    const candidate = ObjectDef.safeParse({
      ...base,
      visual: { ...base.visual, recipe: undefined },
      variants: { original: { label: 'Original' } },
      habitatThemes: { habitats: ['desert'], basis: 'reference-image theme; not a rarity or placement assignment', status: 'provisional' },
    });
    expect(candidate.success).toBe(true);
    expect(candidate.success && candidate.data.visual?.recipe).toBeUndefined();
    expect(candidate.success && candidate.data.variants.original.rarity).toBeUndefined();
    expect(ObjectDef.safeParse({
      ...base,
      habitatThemes: { habitats: ['not-a-habitat-id'], basis: 'reference-image theme', status: 'provisional' },
    }).success).toBe(true); // cross-reference is checked by validateContent against collection.habitats
  });

  it('does not roll or price an object variant without assigned rarity', () => {
    const withoutAssignedRarity = structuredClone(c);
    delete withoutAssignedRarity.objects.objects.hybrid_tree_v1.variants.green.rarity;
    withoutAssignedRarity.collection.objectRewards.unassigned_tree = {
      label: 'Unassigned tree',
      rarity: 'common',
      object: 'hybrid_tree_v1',
      variant: 'green',
      status: 'provisional',
    };
    const pool = habitatPoolOfRarity(withoutAssignedRarity.collection, 'common', withoutAssignedRarity);
    expect(pool.objects.unassigned_tree).toBeUndefined();
    expect(validateContent(withoutAssignedRarity).issues).toContainEqual(expect.objectContaining({
      area: 'collection.objectRewards.unassigned_tree',
      message: expect.stringContaining('has no assigned rarity and cannot be rolled or priced'),
    }));
  });

  it('keeps the four original tree ids and registers all sixteen measured owner trees', () => {
    const ids = Object.keys(c.objects.objects).filter((id) => id.startsWith('hybrid_tree_')).sort();
    expect(ids).toEqual([
      'hybrid_tree_acacia', 'hybrid_tree_banyan', 'hybrid_tree_birch', 'hybrid_tree_cactus', 'hybrid_tree_coconut', 'hybrid_tree_crystal', 'hybrid_tree_dungeon',
      'hybrid_tree_frozen', 'hybrid_tree_ginkgo', 'hybrid_tree_grape', 'hybrid_tree_hollow', 'hybrid_tree_joshua', 'hybrid_tree_molten',
      'hybrid_tree_mushroom', 'hybrid_tree_streampunk', 'hybrid_tree_tropiary', 'hybrid_tree_v1',
      'hybrid_tree_v2', 'hybrid_tree_v3', 'hybrid_tree_v4',
    ]);
    expect(hybrids.map(([id]) => id).sort()).toEqual(['hybrid_tree_v1', 'hybrid_tree_v2', 'hybrid_tree_v3', 'hybrid_tree_v4']);

    for (const id of ids) {
      const tree = c.objects.objects[id]!;
      expect(tree.category).toBe('tree');
      expect(tree.scale).toBe(1);
      expect(tree.height).toBeGreaterThanOrEqual(3.1);
      expect(tree.height).toBeLessThanOrEqual(4.0);
      expect(tree.footprint.radius).toBeGreaterThan(0);
      expect(tree.footprint.blocks).toBe(true);
      expect(tree.collider?.shape).toBe('cylinder');
      if (tree.collider?.shape === 'cylinder') {
        expect(tree.collider.radius).toBeGreaterThan(0);
        expect(tree.collider.height).toBeGreaterThan(0);
      }
      expect(Object.keys(tree.anchors ?? {})).not.toHaveLength(0);
      expect(tree.visual?.representation).toBe('mesh');
      if (!['hybrid_tree_v1', 'hybrid_tree_v2', 'hybrid_tree_v3', 'hybrid_tree_v4'].includes(id)) {
        expect(tree.visual?.recipe).toBeUndefined();
        expect(tree.defaultVariant).toBe('original');
        expect(Object.values(tree.variants).every((variant) => variant.rarity === undefined)).toBe(true);
        const themes = tree.habitatThemes!;
        expect(themes.status).toBe('provisional');
        expect(themes.basis).toBe('reference-image theme; not a rarity or placement assignment');
        const motion = JSON.parse(fs.readFileSync(pub(`assets/environment/tree-lab/${id.replace('hybrid_tree_', 'tree_')}.motion.json`), 'utf8'));
        for (const kind of ['leaf-fall', 'rain-drip', 'snow-accumulation', 'insect-perch', 'creature-shelter']) {
          const source = motion.anchors.find((anchor: { kind: string }) => anchor.kind === kind)!;
          expect(tree.anchors?.[source.id]).toEqual({ pos: source.position, facing: 0, tags: [source.kind] });
        }
      }
    }

    const bank = c.scene.compositions;
    expect(bank).toBeDefined();
    expect(bank!.layouts).toHaveProperty(bank!.active);
    expect(bank!.layouts[bank!.active]!.tiles, 'the active arrangement lives on scene.tiles').toBeUndefined();
    const placed = (bank!.layouts['hybrid-grove']!.tiles ?? [])
      .flatMap((tile) => Object.values(tile.slots).map((slot) => slot.object));
    for (const [id] of hybrids) expect(placed, `${id} is parked in the hybrid-grove layout`).toContain(id);
  });

  for (const [id, o] of recipeTrees) {
    it(`${id}: recipe, atlases and mesh exist and agree with the object's metric contract`, async () => {
      const v = o.visual!;
      const recipePath = v.recipe!;
      const recipe = JSON.parse(fs.readFileSync(pub(recipePath), 'utf8'));
      const b = recipe.bake;
      expect(fs.existsSync(pub(v.mesh))).toBe(true);
      expect(b.cols * b.rows).toBeGreaterThanOrEqual(b.frames);
      expect(b.padding).toBeGreaterThanOrEqual(4);
      expect(b.premultipliedColor).toBe(true);
      const dir = path.dirname(pub(recipePath));
      for (const f of ['color', 'nd'] as const) {
        const m = await sharp(path.join(dir, recipe.bake.files[f])).metadata();
        expect([m.width, m.height], f).toEqual([b.cols * b.frameSize, b.rows * b.frameSize]);
        expect(m.format, f).toBe('png');
        expect(m.hasAlpha, f).toBe(true);
      }
      // the sprite's metric height is the object's height: swapping representation cannot resize the tree
      expect(recipe.metric.height).toBeCloseTo(objectHeight(c, id), 2);
      // anchors live in the object's own metres, inside the baked frame
      for (const a of recipe.anchors) {
        expect(Math.abs(a.position[0])).toBeLessThanOrEqual(b.orthoMeters / 2);
        expect(a.position[1]).toBeGreaterThanOrEqual(0);
        expect(a.position[1]).toBeLessThanOrEqual(b.height * 1.2);
      }
    });
  }

  it('delivers the verified lossless copies of the tree sources, not the decimated lab meshes', async () => {
    await Promise.all(hybrids.map(async ([, o]) => {
      const v = o.visual!;
      const recipe = JSON.parse(fs.readFileSync(pub(v.recipe!), 'utf8'));
      const manifest = JSON.parse(fs.readFileSync(pub(v.mesh.replace(/\.glb$/, '.json')), 'utf8'));
      expect(manifest.originalSha256).toBe(recipe.source.sha256);
      expect(await sha256(pub(v.mesh))).toBe(manifest.sha256);
      const orig = path.join(ROOT, recipe.source.file);
      if (fs.existsSync(orig)) expect(await sha256(orig)).toBe(recipe.source.sha256);
    }));
  });
});

describe('fidelity-first representation', () => {
  const recipe = JSON.parse(fs.readFileSync(pub('assets/environment/visuals/tree_v1/impostor.json'), 'utf8'));
  const lod = c.objects.objects.hybrid_tree_v1.visual!.lod;
  const sinBake = Math.sin((recipe.bake.elevationDeg * Math.PI) / 180);
  it('keeps the source-faithful 3D representation as the default for all four trees', () => {
    expect(lod.zoomStart).toBeLessThan(lod.zoomEnd);
    expect(lod.pitchStartDeg).toBeLessThan(lod.pitchEndDeg);
    for (const [, tree] of hybrids) expect(tree.visual!.representation).toBe('mesh');
  });
  it('keeps later recipe-backed habitat trees explicit about their provisional presentation', () => {
    const pine = c.objects.objects.whisperwood_pine!;
    expect(pine.status).toBe('provisional');
    expect(pine.visual?.recipe).toBe('assets/environment/visuals/tree_v4/impostor.json');
    expect(pine.visual?.mesh).toBe('assets/environment/tree-lab/tree_v4.runtime.glb');
    // New habitat tree: the baked 2.5D "blend" default is an authored provisional choice, not a change to the four
    // source-faithful hybrid trees above. It stays presentation-only; collider, height, anchors and saves are unchanged.
    expect(pine.visual?.representation).toBe('blend');
  });
  it('is all sprite at the bake view, rises monotonically with zoom, and is all mesh when close or off-pitch', () => {
    const z = 10;
    const at = (ratio: number, sin = sinBake) =>
      lodAmount(recipe, lod, ratio * z * recipe.bake.frameSize / (230 * recipe.bake.orthoMeters), 460, z, sin, 1);
    expect(at(0.6)).toBe(0);
    expect(at(0.8)).toBeGreaterThan(0);
    expect(at(0.8)).toBeLessThan(1);
    expect(at(0.91)).toBe(1);
    expect(at(0.6, Math.sin((recipe.bake.elevationDeg + 9) * Math.PI / 180))).toBe(1);
  });
  it('never sends the coverage-masked card into the opaque GTAO prepass', () => {
    const sprite = createImpostorMesh(new MeshStandardMaterial());
    expect(aoSkipReason(sprite)).not.toBeNull();
    expect(aoSkipReason(new Mesh(sprite.geometry, sprite.material))).toBeNull();
  });
});
