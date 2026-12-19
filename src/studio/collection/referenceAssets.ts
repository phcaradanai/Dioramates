/** Studio-only reference boards. These source images are deliberately outside the desktop runtime bundle. */
const treeBoards = import.meta.glob('../../../assets/references/trees/*.png', { eager: true, query: '?url', import: 'default' }) as Readonly<Record<string, string>>;
const creatureBoards = import.meta.glob('../../../assets/references/mons/**/*.png', { eager: true, query: '?url', import: 'default' }) as Readonly<Record<string, string>>;
export const treeReferenceAssets: Readonly<Record<string, string>> = treeBoards;
export const creatureReferenceAssets: Readonly<Record<string, string>> = creatureBoards;
