import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { validateBytes } from 'gltf-validator';

const ids = process.argv.slice(2).filter(arg => /^(CIN|NIM|NOC)-00[1-8]$/.test(arg));
for (const id of ids.length ? ids : [null]) {
  const revision02 = process.argv.includes('--revision-02');
  const family = id?.startsWith("NOC-") ? "noctule" : id?.startsWith('NIM-') ? 'nimbus' : 'cinderpuff';
  const proof = id ? 'reports/art-production/' + family + '-q4/collection/' + id : 'reports/art-production/cinderpuff-q4/CIN-008' + (revision02 ? '/revision-02' : '');
  const assets = 'assets/creature/variants/cinderpuff/';
  const pilot = assets + 'CIN-008-solstice-q4/CIN-008-q4.runtime.glb';
  const source = id ? JSON.parse(await readFile(proof + '/model.json')).glb : revision02 ? assets + 'CIN-008-solstice-q4-r02/CIN-008-q4-r02.runtime.glb' : pilot;
  const baseline = revision02 ? pilot : 'public/assets/creature/variants/cinderpuff/CIN-008.runtime.glb';
  await mkdir(proof, { recursive: true });
  const bytes = await readFile(source);
  const validation = await validateBytes(bytes, { uri: source.split('/').at(-1) });
  await writeFile(proof + '/khronos.json', JSON.stringify(validation, null, 2) + '\n');
  if (validation.issues.numErrors || validation.issues.numWarnings) throw new Error('Khronos validation failed');

  const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } });
  let browser;
  try {
    await server.listen();
    const url = 'http://127.0.0.1:' + server.httpServer.address().port;
    browser = await chromium.launch({
      channel: 'chrome', headless: true,
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    });
    const page = await browser.newPage({ viewport: { width: 800, height: 700 } });
    const failures = [];
    page.on('pageerror', (err) => failures.push(err.message));
    await page.route(url + '/solstice-proof*', (route) => route.fulfill({
      contentType: 'text/html',
      body: '<script type="module" src="/tools/assets/cinderpuff_q4/runtime.js"></script>',
    }));
    await page.route(url + '/candidate.glb', (route) => route.fulfill({ body: bytes }));
    await page.route(url + '/previous.glb', async (route) => route.fulfill({ body: await readFile(baseline) }));
    let matchProjection;
    for (const phase of id ? ['collection'] : revision02 ? ['r01', 'r02'] : ['pilot']) {
      await page.goto(url + '/solstice-proof' + (id ? '?id=' + id : ''));
      await page.waitForFunction(() => !!window.captureSolstice);
      const { images, ...stats } = await page.evaluate((opts) => window.captureSolstice(opts), { phase, matchProjection });
      if (failures.length) throw new Error(failures.join('\n'));
      if (stats.motion.webglError) throw new Error('Gameplay capture has a WebGL error');
      matchProjection = stats.projection;
      const prefix = phase === 'r01' ? 'previous-' : '';
      for (const [name, data] of Object.entries(images)) {
        await writeFile(proof + '/' + prefix + name + '.png', Buffer.from(data.split(',')[1], 'base64'));
      }
      await writeFile(proof + '/' + prefix + 'runtime.json', JSON.stringify(stats, null, 2) + '\n');
      console.log('Rendered', phase, Object.keys(images).join(', '));
    }
  } finally {
    await browser?.close();
    await server.close();
  }
}
