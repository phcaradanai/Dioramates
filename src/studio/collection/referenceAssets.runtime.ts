/**
 * Reference-board-free variant for the production runtime build (aliased by vite.config.ts). Desktop never renders these
 * mood/reference boards: only Studio's collection library does. Keeping their URL graph out of the runtime build means
 * the emitted desktop dist/package does not carry tens of MiB of unused PNGs. Studio dev and build:studio use the
 * real module instead. Exports deliberately match referenceAssets.ts exactly for the shared TypeScript contract.
 */
export const treeReferenceAssets: Readonly<Record<string, string>> = Object.freeze({});
export const creatureReferenceAssets: Readonly<Record<string, string>> = Object.freeze({});
