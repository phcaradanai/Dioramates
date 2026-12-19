/** Explicit opt-in list. An unrelated habitat must still retain the shared defaults. */
export const gardenIds = [
  'forgotten-hollow',
  'oasis-ruins-sanctuary',
  'countryside-waterfall-village',
  'fantasy-tea-garden',
  'frostland-kingdom',
  'pastel-french-garden',
  'golden-oasis',
  'enchanted-twilight-forest',
  'mossy-sanctuary',
  'ember-valley',
  'alien-lunar-garden',
  'clockwork-botanical-garden',
  'crystal-cavern',
] as const;

export const hasGardenLighting = (file: string): boolean =>
  file === 'forest-glade.json' || gardenIds.some(id => file === id + '.json');
