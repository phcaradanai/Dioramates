// Executed by ego-browser nodejs with `options` supplied by browser.mjs.
const assert = (await import('node:assert/strict')).default;
const fs = await import('node:fs/promises');
const { createHash } = await import('node:crypto');
const dir = options.artifacts;
const task = await taskSpace(options.spaceId ?? 'Dioramates production verification');
const page = task.page('p1');
const report = { browser: await page.evaluate(() => navigator.userAgent) };
const shot = (name) => page.screenshot({ path: `${dir}/${name}.png` });
async function compositionShot(name, guides = false) {
  // Capture the full rendered canvas, even when the dialog scrolls at desktop size.
  const url = await page.evaluate(async (showGuides) => {
    const canvas = document.querySelector('#composition-canvas');
    if (!showGuides) return canvas.toDataURL();
    const overlay = document.querySelector('#composition-guide-overlay').cloneNode(true);
    overlay.removeAttribute('style');
    overlay.setAttribute('width', canvas.width);
    overlay.setAttribute('height', canvas.height);
    const image = new Image();
    image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(overlay));
    await image.decode();
    const composite = document.createElement('canvas');
    composite.width = canvas.width;
    composite.height = canvas.height;
    const context = composite.getContext('2d');
    context.drawImage(canvas, 0, 0);
    context.drawImage(image, 0, 0);
    return composite.toDataURL();
  }, guides);
  const png = Buffer.from(url.split(',')[1], 'base64');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [460, 430], `${name}: full desktop frame`);
  await fs.writeFile(`${dir}/${name}.png`, png);
  return createHash('sha256').update(png).digest('hex');
}
const click = (name) => page.click(`loc=role:button[name='${name}']`, { label: `Select ${name}` });
const close = () => click('Close fixture');
const writeDataUrl = (name, url) => fs.writeFile(`${dir}/${name}`, Buffer.from(url.split(',')[1], 'base64'));

async function assets() {
  await click('GLB comparison');
  await page.waitForSelector('#production-glb-status[data-ready="true"]');
  const metrics = await page.evaluate(() => ({ ...document.querySelector('#production-glb-metrics').dataset,
    bounds: JSON.parse(document.querySelector('#production-glb-status').dataset.bounds),
    clips: Array.from(document.querySelector('#production-glb-clip').options, (o) => o.value) }));
  assert.ok(metrics.clips.length && +metrics.triangles > 0, 'GLB fixture renders an authored clip');
  assert.ok(metrics.bounds[0].every((m, i) => Math.abs(m - metrics.bounds[1][i]) < 1e-4), 'Browser rest bounds agree within 0.1 mm');
  const canvas = () => page.evaluate(() => document.querySelector('#production-glb-canvas').toDataURL());
  const poseComparison = () => page.evaluate(() => {
    const source = document.querySelector('#production-glb-canvas');
    const copy = document.createElement('canvas');
    copy.width = source.width; copy.height = source.height;
    const ctx = copy.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0);
    const w = source.width / 2;
    const original = ctx.getImageData(0, 0, w, copy.height).data;
    const optimized = ctx.getImageData(w, 0, w, copy.height).data;
    let changed = 0;
    for (let i = 0; i < original.length; i += 4) {
      if (Math.abs(original[i] - optimized[i]) > 3 || Math.abs(original[i + 1] - optimized[i + 1]) > 3 ||
        Math.abs(original[i + 2] - optimized[i + 2]) > 3) changed++;
    }
    return changed / (w * copy.height);
  });
  const poseStart = await canvas();
  const diffRest = await poseComparison();
  await page.press('#production-glb-pose', 'Home');
  await page.press('#production-glb-pose', 'PageUp');
  await page.press('#production-glb-pose', 'PageUp');
  await page.press('#production-glb-pose', 'PageUp');
  const poseMoved = await canvas();
  const diffMotion = await poseComparison();
  assert.notEqual(poseStart, poseMoved, 'Sampling the authored animation changes the rendered pose');
  assert.ok(diffRest < 0.01 && diffMotion < 0.01, `Matched-pose original vs optimized pixel differences >3/255: ${diffRest}, ${diffMotion}`);
  await writeDataUrl('asset-rest.png', poseStart);
  await writeDataUrl('asset-posed.png', poseMoved);
  await click('Play clip');
  const recording = await page.evaluate(async () => {
    const c = document.querySelector('#production-glb-canvas');
    const stream = c.captureStream(24);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const finished = new Promise((resolve, reject) => {
      recorder.onerror = reject;
      recorder.onstop = () => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(new Blob(chunks, { type: recorder.mimeType }));
      };
    });
    recorder.start();
    await new Promise((r) => setTimeout(r, 1250));
    recorder.stop();
    const data = await finished;
    stream.getTracks().forEach((track) => track.stop());
    return data;
  });
  await click('Pause clip');
  await writeDataUrl('asset-motion.webm', recording);
  assert.ok((await fs.stat(`${dir}/asset-motion.webm`)).size > 4096, 'Playback generated actual video frames');
  await page.selectOption('#production-glb-angle', '1.57');
  await writeDataUrl('asset-side.png', await canvas());
  report.assets = { ...metrics, dirtyFractionRest: diffRest, dirtyFractionMotion: diffMotion, video: 'asset-motion.webm' };
  await close();
}

async function effects() {
  await click('Particle authoring');
  const signature = () => page.evaluate(() => ({ ...document.querySelector('#production-vfx-metrics').dataset,
    image: document.querySelector('#production-vfx-canvas').toDataURL() }));
  const stock = await signature();
  assert.equal(+stock.active, 32, 'The sampled splash contains the configured emissions');
  await page.fill('#production-vfx-count', '16');
  await click('Sample effect');
  const custom = await signature();
  assert.equal(+custom.active, 16);
  assert.notEqual(custom.image, stock.image);
  const download = page.waitForEvent('download');
  await click('Save recipe');
  const path = `${dir}/particle-recipe.json`;
  await (await download).saveAs(path);
  await close();
  await click('Particle authoring');
  await page.setInputFiles('input[aria-label="Load particle recipe"]', [path]);
  await page.waitForFunction(() => document.querySelector('#production-vfx-status').textContent.startsWith('Loaded '));
  const restored = await signature();
  assert.deepEqual(restored, custom, 'A saved and reloaded recipe reproduces pixels and render counts');
  await writeDataUrl('particle-effect.png', restored.image);
  await click('Play effect');
  await page.waitForSelector('#production-vfx-metrics[data-active="0"]');
  for (let i = 0; i < 3; i++) await click('Sample effect');
  assert.deepEqual(await signature(), custom, 'Repeated playback leaves stable counters and pixels');
  await click('Clear effect');
  const { image, ...cleared } = await signature();
  assert.equal(+cleared.active, 0, 'Clearing returns the pool to zero');
  const { image: _, ...sample } = custom;
  report.effects = { sample, cleared, file: 'particle-recipe.json' };
  await close();
}

async function composition() {
  await click('Composition lab');
  await page.waitForSelector('#composition-canvas');
  const captures = [];
  const frame = () => page.evaluate(() => {
    const r = document.querySelector('#composition-canvas').getBoundingClientRect();
    return { size: [Math.round(r.width), Math.round(r.height)], metrics: document.querySelector('#composition-metrics').textContent };
  });
  await page.selectOption('#composition-size', 'desktop');
  for (const camera of ['diagonal', 'reverse']) {
    await page.selectOption('#composition-camera', camera);
    for (const layout of ['single', 'multi']) {
      await page.selectOption('#composition-layout', layout);
      const renders = new Set();
      for (const candidate of ['random', 'symmetric', 'golden', 'asymmetric']) {
        await page.selectOption('#composition-candidate', candidate);
        const { size, metrics } = await frame();
        const name = `composition-${layout}-${candidate}-${camera}`;
        assert.deepEqual(size, [460, 430], 'Matches the desktop window defaults');
        assert.match(metrics, /\(0 unplaced\)/, 'All candidates use the same inventory');
        assert.match(metrics, /approach margin: \d+\.\d+ m/, 'The creature lane remains open');
        renders.add(await compositionShot(name));
        captures.push({ name, size, metrics });
      }
      assert.equal(renders.size, 4, `${layout}, ${camera}: the four placements render differently`);
    }
  }
  await page.selectOption('#composition-candidate', 'golden');
  await page.click('#composition-guide', { label: 'Show composition guides' });
  await page.waitForSelector('#composition-guide-overlay[data-visible="true"]');
  await compositionShot('composition-guides', true);
  await page.click('#composition-guide', { label: 'Hide composition guides' });
  await page.waitForFunction(() => document.querySelector('#composition-guide-overlay').dataset.visible === 'false');
  report.composition = { captures, guides: 'composition-guides.png' };
  await close();
}

async function runtime() {
  if (options.part === 'runtime') await page.goto(`${options.base}/#perf`);
  else await page.click('[data-ws="perf"]', { label: 'Open the live Performance workspace' });
  await page.waitForFunction(() => [...document.querySelectorAll('.panel .kv:first-child > div')].some((row) =>
    row.querySelector('span')?.textContent.startsWith('Frame p95') && parseFloat(row.querySelector('b')?.textContent) > 0));
  const sample = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.panel .kv:first-child > div, .panel .budget')].flatMap((row) => {
    const key = row.querySelector('span')?.textContent;
    const value = row.querySelector('b')?.textContent;
    return key && value ? [[key, value]] : [];
  })));
  report.studio = [await sample()];
  await shot('studio-performance');
  report.studio.push(await sample());
}

try {
  await page.cdp('Log.enable');
  await page.cdp('Runtime.enable');
  if (options.part !== 'runtime') {
    await page.goto(`${options.base}/#production`);
    await page.waitForSelector('[data-ws="production"].active');
  }
  if (['all', 'assets'].includes(options.part)) await assets();
  if (['all', 'effects'].includes(options.part)) await effects();
  if (['all', 'composition'].includes(options.part)) await composition();
  if (['all', 'runtime'].includes(options.part)) await runtime();
  const events = await page.events();
  report.browserErrors = (Array.isArray(events) ? events : events.events ?? []).filter((e) => e.method === 'Runtime.exceptionThrown' ||
    (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error'));
  assert.equal(report.browserErrors.length, 0, 'Browser reported errors');
  await fs.writeFile(`${dir}/${options.part}.json`, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ taskSpaceId: task.spaceId, ...report }, null, 2));
  if (options.spaceId === null) await task.finish({ keep: [] });
} catch (error) {
  console.log({ taskSpaceId: task.spaceId, error: String(error), snapshot: await page.snapshot() });
  throw error;
}
