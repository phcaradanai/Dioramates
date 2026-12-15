export type SourceAssetRecord = {
  path: string;
  kind: 'glb' | 'gltf' | 'blend' | 'fbx' | 'obj' | 'stl' | 'ply' | 'usd' | 'usda' | 'usdc' | 'usdz';
  size: number;
};

/** Read-only metadata endpoint; source GLB bytes are never fetched for inventory. */
export async function loadSourceInventory(fetcher: typeof fetch = fetch): Promise<SourceAssetRecord[]> {
  const response = await fetcher('/api/source-assets', { cache: 'no-store' });
  if (!response.ok) throw new Error(`Source inventory request failed (${response.status})`);
  const body: unknown = await response.json();
  if (!Array.isArray(body)) throw new Error('Source inventory response must be an array');
  return body.filter((item): item is SourceAssetRecord => {
    if (typeof item !== 'object' || item === null) return false;
    const record = item as Record<string, unknown>;
    if (typeof record.path !== 'string' || typeof record.kind !== 'string' ||
        !['glb', 'gltf', 'blend', 'fbx', 'obj', 'stl', 'ply', 'usd', 'usda', 'usdc', 'usdz'].includes(record.kind) ||
        typeof record.size !== 'number') return false;
    const path = record.path.replaceAll('\\', '/');
    return path.startsWith('assets/') && !path.split('/').some((part) => part === '..' || part === '');
  });
}
