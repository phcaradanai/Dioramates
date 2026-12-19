// One-off registration of the four owner trees added 2026-12-18 (acacia, banyan, ginkgo, joshua) as objects.
// Reads the prep/motion reports written by tools/trees/prep.mjs; never touches the raw GLBs. Placement geometry is
// filled afterwards by tools/spatial/derive-bounds.mjs --write. Idempotent: an existing object id is left untouched.
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'content/objects.json';
const doc = JSON.parse(readFileSync(file, 'utf8'));
const SPECS = {
  acacia: { label: 'Savanna Acacia', ref: 'Stylized Low-Poly Acacia Tree', trunk: 0.3, leaves: ['sun_sage_light', 'sun_leaf_green'],
    themes: ['desert', 'wild-west'], note: 'flat-topped umbrella crown on a twisted trunk; wide (≈5.4 m span at 3.5 m)' },
  banyan: { label: 'Majestic Banyan', ref: 'Majestic Stylized Banyan Tree', trunk: 0.85, leaves: ['leaf_green_a', 'leaf_green_c'],
    themes: ['jungle', 'forest'], note: 'broad layered crown with hanging aerial roots; root mass is the collider' },
  ginkgo: { label: 'Golden Ginkgo', ref: 'Golden Ginkgo Tree in Miniature', trunk: 0.24, leaves: ['flower_yellow', 'sun_flower_gold'],
    themes: ['park', 'forest'], note: 'tiered fan-leaf golden crown on a slender trunk' },
  joshua: { label: 'Joshua Tree', ref: 'Stylized Joshua Tree in Bloom', trunk: 0.32, leaves: ['sun_sage_dark', 'sun_sage_mid'],
    themes: ['desert', 'wild-west'], note: 'forked trunk with spiky rosette crowns' },
};
const r4 = (v) => Math.round(v * 10000) / 10000;
const next = {};
for (const [k, v] of Object.entries(doc.objects)) {
  next[k] = v;
  if (k !== 'hybrid_tree_birch') continue;
  for (const [id, s] of Object.entries(SPECS)) {
    const oid = `hybrid_tree_${id}`;
    if (doc.objects[oid]) continue;
    const prep = JSON.parse(readFileSync(`public/assets/environment/tree-lab/tree_${id}.prep.json`, 'utf8'));
    const motion = JSON.parse(readFileSync(`public/assets/environment/tree-lab/tree_${id}.motion.json`, 'utf8'));
    const [ax, az] = prep.trunkAxis;
    const h = prep.height;
    const colH = Math.min(1.7, h * 0.48);
    const anchors = {};
    for (const a of motion.anchors) {
      if (!/_0$/.test(a.id)) continue;
      anchors[a.id] = { pos: a.position.map(r4), facing: 0, tags: [a.kind] };
    }
    const shelter = motion.anchors.find((a) => a.kind === 'creature-shelter')?.position ?? [ax + s.trunk + 0.5, 0, az];
    anchors.rest_front = { pos: [r4(ax), 0, r4(az + s.trunk + 0.5)], facing: 0, tags: ['rest', 'shade', 'tree'] };
    const perch = motion.anchors.find((a) => a.kind === 'insect-perch');
    if (perch) anchors.perch = { pos: perch.position.map(r4), facing: 0, tags: ['perch'] };
    void shelter;
    next[oid] = {
      label: s.label,
      category: 'tree',
      description: `Owner-supplied tree_${id}_v1.glb (reference "${s.ref}"), prepared by tools/trees/prep.mjs at ${h} m: ${s.note}. Raw model untouched; provisional.`,
      scale: 1,
      footprint: { radius: s.trunk + 0.02, blocks: true },
      collider: { shape: 'cylinder', offset: [r4(ax), r4(colH / 2), r4(az)], radius: s.trunk, height: r4(colH) },
      height: h,
      parts: [],
      anchors,
      sway: { amount: id === 'joshua' ? 0.015 : 0.03, speed: 0.5 },
      particles: { kind: 'leaf', colors: s.leaves, rate: id === 'joshua' ? 0.3 : 1.1, emitHeight: [h * 0.55, h * 0.8].map((v) => Math.round(v * 100) / 100), emitRadius: id === 'banyan' || id === 'acacia' ? 1.4 : 0.9 },
      interact: { observe: true, shake: true },
      defaultVariant: 'original',
      variants: { original: { label: 'Original' } },
      visual: { mesh: `assets/environment/tree-lab/tree_${id}.runtime.glb`, representation: 'mesh', seasonal: false },
      habitatThemes: { habitats: s.themes, basis: 'reference-image theme; not a rarity or placement assignment', status: 'provisional' },
      status: 'provisional',
    };
  }
}
doc.objects = next;
writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
console.log('registered', Object.keys(SPECS).map((id) => `hybrid_tree_${id}`).join(', '));
