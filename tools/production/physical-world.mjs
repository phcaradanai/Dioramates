// Runs a real Studio against temporary canonical content, never the user's working or approved files.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { DIRS } from '../content-io.ts';
import { CONTENT_FILES } from '../../src/core/content.ts';

const suite = process.argv[2] === 'compositions'
  ? { id: 'm05', proof: 'forest-composition-proof', port: 5185 }
  : { id: 'm04', proof: 'physical-world-proof', port: 5184 };
const sandbox = await mkdtemp(join(tmpdir(), `pb-${suite.id}-`));
const artifacts = resolve(`reports/tmp/${suite.id}`).replaceAll('\\', '/');
let studio;
try {
  await mkdir(artifacts, { recursive: true });
  await Promise.all([cp(DIRS.working, join(sandbox, 'content'), { recursive: true }), cp(DIRS.bible, join(sandbox, 'bible'), { recursive: true })]);
  for (const key of Object.keys(DIRS)) DIRS[key] = join(sandbox, key === 'working' ? 'content' : key);
  const { default: viteConfig } = await import('../../vite.config.ts');
  const config = typeof viteConfig === 'function' ? await viteConfig({ command: 'serve', mode: 'development' }) : viteConfig;
  const paths = new Map(Object.values(CONTENT_FILES).map((file) => [`/content/${file}`, join(DIRS.working, file)]));
  studio = await createServer({
    ...config, configFile: false,
    server: { ...config.server, host: '127.0.0.1', port: suite.port, open: false },
    plugins: [{
      name: 'sandbox-desktop-content',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          // Vite owns JSON module imports; only serve raw content fetches here.
          const file = paths.get(req.url);
          if (!file) return next();
          try {
            res.setHeader('Content-Type', 'application/json');
            res.end(await readFile(file));
          } catch (error) { next(error); }
        });
      },
    }, ...(config.plugins ?? [])],
  });
  await studio.listen();
  const base = studio.resolvedUrls.local[0].replace(/\/$/, '');
  const runner = await readFile(new URL(`./${suite.proof}.mjs`, import.meta.url), 'utf8');
  const child = spawn('ego-browser', ['nodejs'], { stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true, timeout: 120_000 });
  child.stdin.end(`const options = ${JSON.stringify({ base, artifacts })};\n${runner}`);
  const [code] = await once(child, 'exit');
  process.exitCode = code ?? 1;
} finally {
  await studio?.close();
  await rm(sandbox, { recursive: true, force: true });
}
