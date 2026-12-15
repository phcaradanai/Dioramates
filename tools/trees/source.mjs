import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const root = resolve(import.meta.dirname, '../..');
export const SOURCES = JSON.parse(readFileSync(resolve(root, 'tools/trees/sources.json'), 'utf8'));
const byId = new Map(SOURCES.map((source) => [source.id, source]));

export function sourceFor(id) {
  const source = byId.get(id);
  if (!source) throw new Error(`unknown tree id ${id}; expected ${[...byId.keys()].join(', ')}`);
  return source;
}

export const sourcePath = (id) => resolve(root, sourceFor(id).file);
