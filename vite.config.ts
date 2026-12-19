/// <reference types="vitest/config" />
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import path from 'node:path';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  DIRS, ROOT, approveCandidate, approveSection, approvalLog, createCandidate, listCandidates, listFiles,
  readAllRaw, rejectCandidate, sectionForFile, statusReport, writeReport, writeScreenshot, writeSection,
  type Channel,
} from './tools/content-io.ts';
import { syncBible } from './tools/bible-gen.ts';
import { SECTION_KEYS, HABITAT_SCENES } from './src/core/content.ts';
import type { SectionKey } from './src/core/schema.ts';

/**
 * Studio API — the ONLY write path for canonical content during development.
 * The runtime never writes content; it reads the same files (working or approved channel).
 */
function pocketApi(): Plugin {
  const run = promisify(execFile);
  let baking = false;
  const readBody = (req: IncomingMessage) =>
    new Promise<unknown>((resolve, reject) => {
      let data = '';
      req.setEncoding('utf8');
      req.on('data', (c) => (data += c));
      req.on('end', () => {
        try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); }
      });
      req.on('error', reject);
    });
  const send = (res: ServerResponse, code: number, body: unknown) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  const isSection = (k: string): k is SectionKey => (SECTION_KEYS as string[]).includes(k);
  /** Docs follow the config: after every content write or approval the Bible's generated blocks are rewritten. */
  const syncDocs = () => {
    try {
      const r = syncBible({ check: false });
      return r.problems.length ? { ok: false, problems: r.problems } : { ok: true, rewritten: r.written };
    } catch (e) {
      return { ok: false, problems: [String((e as Error).message)] };
    }
  };
  const watched = [DIRS.working, DIRS.approved, DIRS.candidates, DIRS.rejected, DIRS.reports, DIRS.golden, DIRS.bible];
  const inWatched = (file: string) => watched.some((d) => !path.relative(d, file).startsWith('..'));

  return {
    name: 'pocket-biomes-api',
    configureServer(server: ViteDevServer) {
      server.watcher.add([DIRS.working, DIRS.approved]);
      const notify = (file: string) => {
        const hit = sectionForFile(path.resolve(file));
        if (hit) server.ws.send({ type: 'custom', event: 'pb:content-changed', data: hit });
      };
      server.watcher.on('change', notify);
      server.watcher.on('add', notify);

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://x');
        if (!url.pathname.startsWith('/api/')) return next();
        // Baseline captures are read-only Studio evidence. Resolve only registered habitat IDs.
        const cameraBaseline = /^\/api\/habitat-camera-baseline\/([a-z0-9-]+)$/.exec(url.pathname)?.[1];
        if (req.method === 'GET' && cameraBaseline) {
          if (!Object.hasOwn(HABITAT_SCENES, cameraBaseline)) return send(res, 404, { error: 'Unknown habitat' });
          if (url.searchParams.has('frame')) {
            const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'reports/production/tile-ownership/before/manifest.json'), 'utf8')) as { rows: { scene: string; camera: unknown }[] };
            const row = manifest.rows.find((entry) => entry.scene === cameraBaseline);
            return row ? send(res, 200, row.camera) : send(res, 404, { error: 'Baseline frame unavailable' });
          }
          const file = path.join(ROOT, 'reports/production/tile-ownership/before', cameraBaseline + '.png');
          if (!fs.existsSync(file)) return send(res, 404, { error: 'Baseline unavailable' });
          res.setHeader('Content-Type', 'image/png');
          res.setHeader('Cache-Control', 'no-store');
          return res.end(fs.readFileSync(file));
        }
        const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
        try {
          // GET /api/content?channel=working|approved&scene=<id>
          if (req.method === 'GET' && parts[0] === 'content' && !parts[1]) {
            const channel = (url.searchParams.get('channel') ?? 'working') as Channel;
            const sceneId = url.searchParams.get('scene') ?? undefined;
            return send(res, 200, { channel, sections: readAllRaw(channel, sceneId) });
          }
          // PUT /api/content/:section
          if (req.method === 'PUT' && parts[0] === 'content' && parts[1] && isSection(parts[1])) {
            const sceneId = url.searchParams.get('scene') ?? undefined;
            const r = writeSection(parts[1], await readBody(req), 'working', sceneId);
            return send(res, r.ok ? 200 : 422, r.ok ? { ...r, bible: syncDocs() } : r);
          }
          if (req.method === 'POST' && url.pathname === '/api/visual/bake') {
            const body = (await readBody(req)) as { id?: string; size?: number; quality?: string } | null;
            if (!body || typeof body.id !== 'string' || !/^tree_v[1-4]$/.test(body.id) ||
                typeof body.size !== 'number' || ![256, 512, 1024, 2048].includes(body.size) ||
                typeof body.quality !== 'string' || !['lossless', '95', '88'].includes(body.quality)) {
              return send(res, 422, { error: 'Select a supplied tree, 256/512/1024/2048 pixels per view, and a supported encoding' });
            }
            if (baking) return send(res, 409, { error: 'A tree bake is already running' });
            baking = true;
            try {
              await run(process.execPath, ['tools/trees/bake.mjs', body.id.slice(5), '--size', String(body.size), '--quality', body.quality], {
                cwd: ROOT, maxBuffer: 4 * 1024 * 1024, windowsHide: true,
              });
              return send(res, 200, { ok: true });
            } catch (e) {
              const err = e as Error & { stderr?: string };
              return send(res, 500, { error: err.stderr?.trim().slice(-1500) || err.message });
            } finally {
              baking = false;
            }
          }
          // PUT /api/visual: editable recipe blocks; atlas files are never touched.
          if (req.method === 'PUT' && url.pathname === '/api/visual') {
            if (baking) return send(res, 409, { error: 'Wait for the tree bake before saving the recipe' });
            const body = (await readBody(req)) as { recipe?: string; look?: unknown; motion?: unknown; anchors?: unknown };
            const rel = body.recipe ?? '';
            if (!/^assets\/environment\/visuals\/[a-z0-9_-]+\/impostor\.json$/.test(rel)) return send(res, 422, { error: 'bad recipe path' });
            const abs = path.resolve(ROOT, 'public', rel);
            if (!fs.existsSync(abs)) return send(res, 404, { error: 'not found' });
            const recipe = JSON.parse(fs.readFileSync(abs, 'utf8'));
            for (const k of ['look', 'motion', 'anchors'] as const) if (body[k] !== undefined) recipe[k] = body[k];
            fs.writeFileSync(abs, JSON.stringify(recipe, null, 2) + '\n');
            return send(res, 200, { file: rel });
          }
          if (req.method === 'GET' && parts[0] === 'status') return send(res, 200, { sections: statusReport(), log: approvalLog() });
          // POST /api/approve/:section   (human action from the Review panel)
          if (req.method === 'POST' && parts[0] === 'approve' && parts[1] && isSection(parts[1])) {
            const body = (await readBody(req)) as { note?: string };
            const r = approveSection(parts[1], body.note ?? '');
            return send(res, 'error' in r ? 422 : 200, 'error' in r ? r : { ...r, bible: syncDocs() });
          }
          if (parts[0] === 'candidates') {
            if (req.method === 'GET') return send(res, 200, listCandidates());
            if (req.method === 'POST' && !parts[1]) {
              const r = createCandidate((await readBody(req)) as Parameters<typeof createCandidate>[0]);
              return send(res, 'error' in r ? 422 : 200, r);
            }
            if (req.method === 'POST' && parts[1] && parts[2] === 'reject') {
              const body = (await readBody(req)) as { reason?: string };
              const r = rejectCandidate(parts[1], body.reason ?? '');
              return send(res, 'error' in r ? 422 : 200, r);
            }
            if (req.method === 'POST' && parts[1] && parts[2] === 'approve') {
              const body = (await readBody(req)) as { note?: string };
              const r = approveCandidate(parts[1], body.note ?? '');
              return send(res, 'error' in r ? 422 : 200, 'error' in r ? r : { ...r, bible: syncDocs() });
            }
          }
          if (req.method === 'POST' && parts[0] === 'reports') {
            const body = (await readBody(req)) as { name: string; data: unknown };
            return send(res, 200, { file: writeReport(body.name, body.data) });
          }
          if (req.method === 'POST' && parts[0] === 'screenshots') {
            const body = (await readBody(req)) as { name: string; dataUrl: string };
            return send(res, 200, { file: writeScreenshot(body.name, body.dataUrl) });
          }
          if (req.method === 'GET' && parts[0] === 'library') {
            const reportFiles = listFiles(DIRS.reports, ['.json']);
            return send(res, 200, {
              bible: listFiles(DIRS.bible, ['.md']),
              decisions: listFiles(path.join(DIRS.bible, 'decisions'), ['.md']),
              references: listFiles(DIRS.references, ['.webp', '.png', '.jpg', '.jpeg']),
              golden: listFiles(DIRS.golden, ['.webp', '.png', '.jpg', '.jpeg']),
              screenshots: listFiles(DIRS.screenshots, ['.png']),
              reports: reportFiles,
            });
          }
          if (req.method === 'GET' && parts[0] === 'source-assets' && parts.length === 1) {
            // Studio-only discovery: never import or bundle source models to enumerate them.
            const modelKinds = /\.(glb|gltf|blend|fbx|obj|stl|ply|usd|usda|usdc|usdz)$/i;
            const files = ['assets/models_mesh', 'assets/creature', 'public/assets'].flatMap((family) => {
              const dir = path.join(ROOT, family);
              return fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }) : [];
            });
            return send(res, 200, files.flatMap((entry) => {
              const kind = modelKinds.exec(entry.name)?.[1]?.toLowerCase();
              if (!entry.isFile() || !kind) return [];
              const absolute = path.join(entry.parentPath, entry.name);
              const stat = fs.lstatSync(absolute, { throwIfNoEntry: false });
              const logicalPath = path.relative(ROOT, absolute).split(path.sep).join('/').replace(/^public\//, '');
              return stat?.isFile() ? [{ path: logicalPath, kind, size: stat.size }] : [];
            }).sort((a, b) => a.path.localeCompare(b.path)));
          }
          if (req.method === 'GET' && parts[0] === 'file') {
            // read-only access to project text files for the Bible browser (no path escapes)
            const rel = url.searchParams.get('path') ?? '';
            const abs = path.resolve(ROOT, rel);
            if (path.relative(ROOT, abs).startsWith('..') || !fs.existsSync(abs)) return send(res, 404, { error: 'not found' });
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            return res.end(fs.readFileSync(abs, 'utf8'));
          }
          return send(res, 404, { error: `unknown endpoint ${req.method} ${url.pathname}` });
        } catch (e) {
          return send(res, 500, { error: String((e as Error)?.stack ?? e) });
        }
      });
    },
    // Content/report files are data, not modules: never trigger a page reload for them.
    handleHotUpdate(ctx) {
      if (path.resolve(ctx.file) === path.join(DIRS.working, 'registry.json')) {
        ctx.server.ws.send({ type: 'full-reload' });
        return [];
      }
      if (inWatched(ctx.file)) return [];
    },
  };
}

/** Reference boards are huge source-study PNGs used only by Studio's library view. Keep them out of the runtime graph. */
function referenceBoardSeparation(includeBoards: boolean): Plugin {
  const virtual = path.join(ROOT, 'src/studio/collection/referenceAssets.ts');
  const stub = path.join(ROOT, 'src/studio/collection/referenceAssets.runtime.ts');
  return {
    name: 'pocket-biomes-reference-board-separation',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source !== './referenceAssets.ts' || !importer) return null;
      if (path.resolve(path.dirname(importer.split('?')[0]), source) !== virtual) return null;
      return includeBoards ? virtual : stub;
    },
  };
}

export default defineConfig(({ command, mode }) => {
  // `vite`/`vite build --mode studio`: full Studio assets for authoring/preview. Plain `vite build` (desktop/package):
  // the reference-board URL graph resolves to the empty module, so no mood-board PNG is emitted or shipped.
  const includeReferenceBoards = command === 'serve' || mode === 'studio';
  return {
  plugins: [pocketApi(), referenceBoardSeparation(includeReferenceBoards)],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    fs: { allow: [ROOT] },
    // Windows fs.watch drops/merges events for rapid successive writes (editor saves, agent edits, Studio
    // saves); wait until a file is stable so one event carries the final content.
    watch: { awaitWriteFinish: { stabilityThreshold: 140, pollInterval: 40 } },
  },
  build: {
    target: 'es2023',
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        studio: path.join(ROOT, 'index.html'),
        desktop: path.join(ROOT, 'desktop.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Spawn-heavy CLI tests and long motion streams legitimately take 3-5 s alone; under parallel workers they can cross
    // Vitest's 5 s default. A 20 s ceiling keeps timeouts for hangs without flaking on scheduler load.
    testTimeout: 20_000,
  },
  };
});
