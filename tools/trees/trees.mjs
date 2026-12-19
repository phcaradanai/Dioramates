// Per-tree prep parameters (metres, fractions of tree height).
export const TREES = {
  v1: { height: 3.6, rootHold: 0.12, crownStart: 0.38, crownRadius: 1.4, leafColour: [0.12, 0.3] },
  v2: { height: 3.6, rootHold: 0.12, crownStart: 0.38, crownRadius: 1.4, leafColour: [0.12, 0.3] },
  v3: { height: 3.4, rootHold: 0.12, crownStart: 0.38, crownRadius: 1.4, leafColour: [0.12, 0.3] },
  v4: { height: 3.6, rootHold: 0.12, crownStart: 0.2, crownRadius: 1.1, leafColour: [0.12, 0.3] },
  cactus: { height: 3.4, rootHold: 0.18, crownStart: 0.36, crownRadius: 0.55, leafColour: [2, 3], trunkScale: 0.25, branchScale: 0.2, flutterScale: 0, branches: 6 },
  coconut: { height: 3.8, rootHold: 0.1, crownStart: 0.58, crownRadius: 1.35, leafColour: [0.1, 0.28], branches: 12 },
  dungeon: { height: 3.5, rootHold: 0.1, crownStart: 0.3, crownRadius: 1.15, leafColour: [2, 3], trunkScale: 0, branchScale: 0, flutterScale: 0, branches: 8 },
  grape: { height: 3.4, rootHold: 0.12, crownStart: 0.3, crownRadius: 1.25, leafColour: [0.12, 0.3], branches: 10 },
  hollow: { height: 3.7, rootHold: 0.14, crownStart: 0.32, crownRadius: 1.2, leafColour: [0.12, 0.32], branches: 10 },
  mushroom: { height: 3.4, rootHold: 0.12, crownStart: 0.42, crownRadius: 0.9, leafColour: [2, 3], trunkScale: 0.25, branchScale: 0.08, flutterScale: 0, branches: 6 },
  // Owner trees added 2026-12-15 (raw GLBs in assets/models_mesh/trees). Crystal/gem and brass trees are rigid like
  // dungeon; the weeping frozen crystals keep a gentle branch sway; the topiary keeps leafy flutter.
  crystal: { height: 3.5, rootHold: 0.1, crownStart: 0.3, crownRadius: 1.15, leafColour: [2, 3], trunkScale: 0, branchScale: 0, flutterScale: 0, branches: 8 },
  frozen: { height: 3.7, rootHold: 0.12, crownStart: 0.3, crownRadius: 1.65, leafColour: [2, 3], trunkScale: 0.25, branchScale: 0.3, flutterScale: 0, branches: 12 },
  molten: { height: 3.5, rootHold: 0.13, crownStart: 0.34, crownRadius: 1.3, leafColour: [2, 3], trunkScale: 0.25, branchScale: 0.25, flutterScale: 0, branches: 10 },
  streampunk: { height: 3.4, rootHold: 0.12, crownStart: 0.4, crownRadius: 1.3, leafColour: [2, 3], trunkScale: 0, branchScale: 0, flutterScale: 0, branches: 10 },
  tropiary: { height: 3.8, rootHold: 0.12, crownStart: 0.34, crownRadius: 1.15, leafColour: [0.12, 0.3], trunkScale: 0.35, branchScale: 0.4, flutterScale: 0.6, branches: 10 },
  birch: { height: 3.35, rootHold: 0.12, crownStart: 0.34, crownRadius: 1.0, leafColour: [0.12, 0.32], branches: 10 },
  // Owner trees added 2026-12-18 (habitat art correction): flat-topped savanna acacia, aerial-root banyan, golden ginkgo, joshua.
  acacia: { height: 3.5, rootHold: 0.12, crownStart: 0.5, crownRadius: 1.5, leafColour: [0.12, 0.3], branches: 10 },
  banyan: { height: 3.8, rootHold: 0.16, crownStart: 0.42, crownRadius: 1.6, leafColour: [0.12, 0.3], trunkScale: 0.4, branchScale: 0.6, branches: 12 },
  ginkgo: { height: 3.4, rootHold: 0.12, crownStart: 0.34, crownRadius: 1.15, leafColour: [0.12, 0.3], branches: 10 },
  joshua: { height: 3.3, rootHold: 0.14, crownStart: 0.4, crownRadius: 1.0, leafColour: [0.12, 0.3], trunkScale: 0.3, branchScale: 0.3, flutterScale: 0.2, branches: 8 },
};
